// Everything the UI offers maps 1:1 to a function in src/lib/simulator.py.

export type GateKind = 'one' | 'two' | 'three' | 'user' | 'read' | 'error';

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
  { id: 'READOUT', label: 'Readout', span: 1, kind: 'read', tip: 'Read one qubit in the middle of the circuit', call: 'readout' },
  { id: 'ERROR', label: 'Error', span: 1, kind: 'error', tip: 'An error on the qubits of the code', call: 'apply_error' },
  { id: 'CUSTOM', label: 'Custom', span: 1, kind: 'user', tip: 'Your own unitary matrix' },
  { id: 'CU', label: 'C-U', span: 1, kind: 'user', tip: 'Controlled-U: control and target on any qubits' },
];

export const GATE_GROUPS: { title: string; kind: GateKind }[] = [
  { title: 'Single-qubit', kind: 'one' },
  { title: 'Two-qubit', kind: 'two' },
  { title: 'Three-qubit', kind: 'three' },
  { title: 'Intermediate readout', kind: 'read' },
  { title: 'User-defined', kind: 'user' },
];

// Matrices the user can pick for Custom / C-U gates (functions from the notebook).
export const MATRICES = ['X_gate', 'Y_gate', 'Z_gate', 'H_gate', 'S_gate', 'T_gate'];

export type ArchId = 'ideal' | 'transmon' | 'ion' | 'photonic' | 'atom' | 'spin';
export type ChanId = 'depol' | 't1' | 't2' | 'loss' | 'bitflip' | 'phaseflip' | 'overrot' | 'readout';
export type NoiseParamId = 'single_qubit_depolarizing_probability' | 'multi_qubit_depolarizing_probability' | 'relaxation_time' | 'coherence_time'
  | 'loss_probability' | 'bit_flip_probability' | 'phase_flip_probability' | 'over_rotation_angle' | 'readout_error_probability'
  | 'single_qubit_gate_duration' | 'multi_qubit_gate_duration';

export interface NoiseParam { id: NoiseParamId; name: string; short: string; kind: 'probability' | 'time' | 'angle'; generic: string }

export const NOISE_PARAMS: Record<NoiseParamId, NoiseParam> = Object.fromEntries(([
  ['single_qubit_depolarizing_probability', 'Depolarizing, 1-qubit gates', '1-qubit gates', 'probability', '0.001'],
  ['multi_qubit_depolarizing_probability', 'Depolarizing, multi-qubit gates', 'multi-qubit gates', 'probability', '0.01'],
  ['relaxation_time', 'T1', 'T1', 'time', '100 µs'],
  ['coherence_time', 'T2', 'T2', 'time', '80 µs'],
  ['loss_probability', 'Particle loss', 'probability', 'probability', '0.01'],
  ['bit_flip_probability', 'Bit-flip', 'probability', 'probability', '0.01'],
  ['phase_flip_probability', 'Phase-flip', 'probability', 'probability', '0.01'],
  ['over_rotation_angle', 'Over-rotation', 'angle (rad)', 'angle', '0.01'],
  ['readout_error_probability', 'Readout error', 'probability', 'probability', '0.01'],
  ['single_qubit_gate_duration', 'Gate time, 1 qubit', '1-qubit gates', 'time', '30 ns'],
  ['multi_qubit_gate_duration', 'Gate time, multi-qubit', 'multi-qubit gates', 'time', '250 ns'],
] as [NoiseParamId, string, string, NoiseParam['kind'], string][]).map(([id, name, short, kind, generic]) => [id, { id, name, short, kind, generic }])) as Record<NoiseParamId, NoiseParam>;

export interface Arch {
  id: ArchId; name: string; preset: string | null; doc: string;
  on: Partial<Record<ChanId, boolean>>;
  val: Partial<Record<NoiseParamId, string>>;
  forbid: Partial<Record<ChanId, string>>;
}

const val = (one: string, multi: string, readout: string, rest: Arch['val'] = {}): Arch['val'] => ({
  single_qubit_depolarizing_probability: one, multi_qubit_depolarizing_probability: multi, readout_error_probability: readout, ...rest,
});
const times = (t1: string, t2: string, one: string, multi: string): Arch['val'] => ({
  relaxation_time: t1, coherence_time: t2, single_qubit_gate_duration: one, multi_qubit_gate_duration: multi,
});

export const ARCHS: Arch[] = [
  { id: 'ideal', name: 'Ideal', preset: null, doc: 'Qubits and states', on: {}, val: {}, forbid: {} },
  { id: 'transmon', name: 'Transmon', preset: 'transmon', doc: 'Transmon', on: { depol: true, t1: true, t2: true, readout: true },
    val: val('0.001', '0.01', '0.02', times('100 µs', '80 µs', '30 ns', '250 ns')), forbid: { loss: 'Transmon qubits cannot be lost' } },
  { id: 'ion', name: 'Trapped ion', preset: 'trapped_ion', doc: 'Trapped ion', on: { depol: true, t2: true, readout: true },
    val: val('0.0001', '0.003', '0.001', times('100 s', '1 s', '10 µs', '200 µs')), forbid: { t1: 'No T1 for trapped ions', loss: 'Ions are not lost here' } },
  { id: 'photonic', name: 'Photonic', preset: 'photonic', doc: 'Photonic', on: { loss: true, depol: true, readout: true },
    val: val('0', '0.05', '0.05', { loss_probability: '0.02' }), forbid: { t1: 'No T1 for photons', t2: 'No T2 for photons' } },
  { id: 'atom', name: 'Neutral atom', preset: 'neutral_atom', doc: 'Neutral atom', on: { depol: true, loss: true, t1: true, t2: true, readout: true },
    val: val('0.0005', '0.005', '0.005', { loss_probability: '0.001', ...times('10 s', '10 ms', '1 µs', '250 ns') }), forbid: {} },
  { id: 'spin', name: 'Spin qubit', preset: 'spin_qubit', doc: 'Spin qubit', on: { depol: true, t1: true, t2: true, readout: true },
    val: val('0.001', '0.01', '0.01', times('1 ms', '20 µs', '100 ns', '200 ns')), forbid: { loss: 'Electrons are not lost here' } },
];

export const CHANNELS: { id: ChanId; name: string; doc: string; params: NoiseParamId[] }[] = [
  { id: 'depol', name: 'Depolarizing', doc: 'Depolarizing', params: ['single_qubit_depolarizing_probability', 'multi_qubit_depolarizing_probability'] },
  { id: 't1', name: 'Amplitude damping, T1', doc: 'Amplitude damping (T1)', params: ['relaxation_time'] },
  { id: 't2', name: 'Phase damping, T2', doc: 'Phase damping (T2)', params: ['coherence_time'] },
  { id: 'loss', name: 'Particle loss', doc: 'Particle loss', params: ['loss_probability'] },
  { id: 'bitflip', name: 'Bit-flip', doc: 'Bit-flip', params: ['bit_flip_probability'] },
  { id: 'phaseflip', name: 'Phase-flip', doc: 'Phase-flip', params: ['phase_flip_probability'] },
  { id: 'overrot', name: 'Over-rotation', doc: 'Over-rotation', params: ['over_rotation_angle'] },
  { id: 'readout', name: 'Readout error', doc: 'Readout error', params: ['readout_error_probability'] },
];

export interface Param { key: string; label: string; value: string }
export interface Measure { id: string; name: string; doc: string; params: Param[] }

const q = (): Param => ({ key: 'q', label: 'Qubit', value: '0' });
export const MEASURES: Measure[] = [
  { id: 'readout', name: 'Readout', doc: 'Readout', params: [{ key: 'qs', label: 'Qubits (empty = all)', value: '' }] },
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

export type OutId = 'readout' | 'stats' | 'state' | 'probs' | 'amps' | 'bloch' | 'density' | 'cov' | 'purity' | 'entropy' | 'tomo' | 'accuracy' | 'view3d';
export const OUTPUT_GROUPS: { title: string; items: { id: OutId; name: string; doc: string }[] }[] = [
  { title: 'Whole circuit', items: [
    { id: 'readout', name: 'Readout', doc: 'Readout' },
    { id: 'stats', name: 'Output statistics', doc: 'Output statistics' },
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
