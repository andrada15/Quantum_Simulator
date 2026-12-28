// Everything the UI offers maps 1:1 to a function in public/simulator.py.

export type GateKind = 'one' | 'two' | 'three' | 'user';

export interface GateDef {
  id: string;        // name used in the circuit JSON (same as export_circuit)
  label: string;     // text on the tile
  span: number;      // how many neighbouring qubits it covers (q, q+1, …)
  kind: GateKind;
  tip: string;
  call?: string;     // State method for named gates
}

export const GATES: GateDef[] = [
  { id: 'H', label: 'H', span: 1, kind: 'one', tip: 'Hadamard', call: 'apply_H_gate' },
  { id: 'X', label: 'X', span: 1, kind: 'one', tip: 'Pauli-X', call: 'apply_X_gate' },
  { id: 'S', label: 'S', span: 1, kind: 'one', tip: 'Phase S', call: 'apply_S_gate' },
  { id: 'CNOT', label: 'CNOT', span: 2, kind: 'two', tip: 'Control q, target q+1', call: 'apply_CNOT_gate' },
  { id: 'CNOT10', label: 'CNOT10', span: 2, kind: 'two', tip: 'Control q+1, target q', call: 'apply_CNOT10_gate' },
  { id: 'CH', label: 'CH', span: 2, kind: 'two', tip: 'Controlled-H', call: 'apply_CH_gate' },
  { id: 'SWAP', label: 'SWAP', span: 2, kind: 'two', tip: 'Swap q and q+1', call: 'apply_SWAP_gate' },
  { id: 'CY', label: 'CY', span: 2, kind: 'two', tip: 'Controlled-Y', call: 'CY' },
  { id: 'CZ', label: 'CZ', span: 2, kind: 'two', tip: 'Controlled-Z', call: 'CZ' },
  { id: 'CT', label: 'CT', span: 2, kind: 'two', tip: 'Controlled-T', call: 'CT' },
  { id: 'CS', label: 'CS', span: 2, kind: 'two', tip: 'Controlled-S', call: 'CS' },
  { id: 'TOFFOLI', label: 'TOFFOLI', span: 3, kind: 'three', tip: 'Controls q, q+1; target q+2', call: 'apply_TOFFOLI_gate' },
  { id: 'CUSTOM', label: 'Custom', span: 1, kind: 'user', tip: 'Your own unitary matrix' },
  { id: 'CU', label: 'C-U', span: 1, kind: 'user', tip: 'Controlled-U: control and target on any qubits' },
];

export const GATE_GROUPS: { title: string; kind: GateKind }[] = [
  { title: 'Single-qubit', kind: 'one' },
  { title: 'Two-qubit', kind: 'two' },
  { title: 'Three-qubit', kind: 'three' },
  { title: 'User-defined', kind: 'user' },
];

// Matrices the user can pick for Custom / C-U gates (functions from the notebook).
export const MATRICES = ['X_gate', 'Y_gate', 'Z_gate', 'H_gate', 'S_gate', 'T_gate'];

export type ArchId = 'ideal' | 'transmon' | 'ion' | 'photonic' | 'atom' | 'spin';
export type ChanId = 'depol' | 't1' | 't2' | 'loss' | 'bitflip' | 'phaseflip' | 'overrot';

export interface Arch {
  id: ArchId; name: string; preset: string | null; doc: string;
  on: Partial<Record<ChanId, boolean>>;
  val: Partial<Record<ChanId, string>>;
  forbid: Partial<Record<ChanId, string>>;
}

export const ARCHS: Arch[] = [
  { id: 'ideal', name: 'Ideal', preset: null, doc: 'Qubits and states', on: {}, val: {}, forbid: {} },
  { id: 'transmon', name: 'Transmon', preset: 'transmon', doc: 'Transmon', on: { depol: true, t1: true, t2: true }, val: { depol: '1e-3 / 1e-2', t1: '100 µs', t2: '80 µs' },
    forbid: { loss: 'Transmon qubits cannot be lost' } },
  { id: 'ion', name: 'Trapped ion', preset: 'trapped_ion', doc: 'Trapped ion', on: { depol: true, t2: true }, val: { depol: '1e-4 / 3e-3', t2: '1 s' },
    forbid: { t1: 'No T1 for trapped ions', loss: 'Ions are not lost here' } },
  { id: 'photonic', name: 'Photonic', preset: 'photonic', doc: 'Photonic', on: { loss: true, depol: true }, val: { loss: '0.02', depol: '— / 0.05' },
    forbid: { t1: 'No T1 for photons', t2: 'No T2 for photons' } },
  { id: 'atom', name: 'Neutral atom', preset: 'neutral_atom', doc: 'Neutral atom', on: { depol: true, loss: true, t1: true, t2: true }, val: { depol: '5e-4 / 5e-3', loss: '1e-3', t1: '10 s', t2: '10 ms' }, forbid: {} },
  { id: 'spin', name: 'Spin qubit', preset: 'spin_qubit', doc: 'Spin qubit', on: { depol: true, t1: true, t2: true }, val: { depol: '1e-3 / 1e-2', t1: '1 ms', t2: '20 µs' },
    forbid: { loss: 'Electrons are not lost here' } },
];

export const CHANNELS: { id: ChanId; name: string; doc: string; generic?: string }[] = [
  { id: 'depol', name: 'Depolarizing', doc: 'Depolarizing' },
  { id: 't1', name: 'Amplitude damping, T1', doc: 'Amplitude damping (T1)' },
  { id: 't2', name: 'Phase damping, T2', doc: 'Phase damping (T2)' },
  { id: 'loss', name: 'Particle loss', doc: 'Particle loss' },
  { id: 'bitflip', name: 'Bit-flip', doc: 'Bit-flip', generic: 'p = 0.01' },
  { id: 'phaseflip', name: 'Phase-flip', doc: 'Phase-flip', generic: 'p = 0.01' },
  { id: 'overrot', name: 'Over-rotation', doc: 'Over-rotation', generic: '0.01 rad' },
];

export interface Param { key: string; label: string; value: string }
export interface Measure { id: string; name: string; doc: string; params: Param[] }

const q = (): Param => ({ key: 'q', label: 'Qubit', value: '0' });
export const MEASURES: Measure[] = [
  { id: 'sample', name: 'Sample', doc: 'Sample', params: [] },
  { id: 'proj', name: 'Z-basis', doc: 'Z-basis', params: [] },
  { id: 'single', name: 'Single qubit', doc: 'Single qubit', params: [q()] },
  { id: 'several', name: 'Several qubits', doc: 'Several qubits', params: [{ key: 'qs', label: 'Qubits', value: '0, 1' }] },
  { id: 'pm', name: 'X-basis', doc: 'X-basis', params: [q()] },
  { id: 'povm', name: 'POVM', doc: 'POVM', params: [q()] },
  { id: 'weak', name: 'Weak', doc: 'Weak', params: [q(), { key: 'eps', label: 'eps', value: '0.2' }] },
  { id: 'cont', name: 'Continuous', doc: 'Continuous',
    params: [q(), { key: 'steps', label: 'Steps', value: '50' }, { key: 'dt', label: 'dt', value: '0.01' }, { key: 'strength', label: 'Strength', value: '5' }] },
  { id: 'destr', name: 'Destructive', doc: 'Destructive', params: [q()] },
  { id: 'indirect', name: 'Indirect', doc: 'Indirect', params: [q(), { key: 'theta', label: 'theta (rad)', value: '3.14159' }] },
  { id: 'parity', name: 'Parity', doc: 'Parity', params: [{ key: 'q1', label: 'q1', value: '0' }, { key: 'q2', label: 'q2', value: '1' }] },
  { id: 'bell', name: 'Bell', doc: 'Bell', params: [q()] },
];

export type OutId = 'state' | 'probs' | 'amps' | 'bloch' | 'density' | 'cov' | 'purity' | 'entropy' | 'tomo' | 'accuracy' | 'view3d';
export const OUTPUT_GROUPS: { title: string; items: { id: OutId; name: string; doc: string }[] }[] = [
  { title: 'Whole circuit', items: [
    { id: 'state', name: 'State vector', doc: 'Qubits and states' },
    { id: 'probs', name: 'Probabilities', doc: 'Probabilities and amplitudes' },
    { id: 'amps', name: 'Amplitudes', doc: 'Probabilities and amplitudes' },
  ] },
  { title: 'Chosen qubits', items: [
    { id: 'bloch', name: 'Bloch sphere', doc: 'Bloch sphere' },
    { id: 'density', name: 'Density matrix', doc: 'Reduced density matrix' },
    { id: 'cov', name: 'Covariance matrix', doc: 'Covariance matrix' },
    { id: 'purity', name: 'Purity', doc: 'Density matrix and purity' },
    { id: 'entropy', name: 'Von Neumann entropy', doc: 'Von Neumann entropy' },
  ] },
  { title: 'Tomography', items: [
    { id: 'tomo', name: 'Reconstructed state', doc: 'State tomography' },
    { id: 'accuracy', name: 'Accuracy', doc: 'Measurements and accuracy' },
  ] },
  { title: 'Hardware', items: [{ id: 'view3d', name: '3D view', doc: 'Transmon' }] },
];
