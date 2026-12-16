export const EXAMPLES: { title: string; sub: string; code: string }[] = [
  { title: 'Bell state', sub: 'H + CNOT on two qubits', code: 's = State(2)\ns.apply_H_gate(0)\ns.apply_CNOT_gate(0)\nprint(np.round(s.state, 3))' },
  { title: 'Measure all qubits', sub: 'projective_measurement', code: 's = State(2)\ns.apply_H_gate(0)\ns.apply_CNOT_gate(0)\nprint(s.projective_measurement())' },
  { title: 'Bell measurement', sub: 'measure_bell', code: 's = State(2)\ns.apply_H_gate(0)\ns.apply_CNOT_gate(0)\nprint(s.measure_bell(0))' },
  { title: 'Custom gate', sub: 'apply_custom_gate with a matrix', code: 's = State(1)\ns.initialize_state([1])\ns.apply_custom_gate(T_gate(), 1, 0)\nprint(np.round(s.state, 3))' },
  { title: 'Controlled-U', sub: 'control and target on any qubits', code: 's = State(3)\ns.initialize_state([1, 0, 0])\ns.apply_controlled_U(X_gate(), 1, 0, 2)\nprint(s.sample())' },
  { title: 'Noise + density matrix', sub: 'mixed state, purity', code: 's = State(2, noise=NoiseModel.transmon())\ns.apply_H_gate(0)\ns.apply_CNOT_gate(0)\nrho = s.compute_density_matrix(shots=500)\nprint(round(s.purity(rho), 3))' },
  { title: 'Export / import circuit', sub: 'JSON file', code: 's = State(2)\ns.apply_H_gate(0)\ns.apply_CNOT_gate(0)\ns.export_circuit("bell.json")\n\nr = State(2)\nr.import_circuit("bell.json")\nprint(r.circuit)' },
  { title: 'Measure in X-basis', sub: 'measure_pm_Hadamard', code: 's = State(1)\ns.apply_H_gate(0)\nprint(s.measure_pm_Hadamard(0))' },
];

export const API: { title: string; items: [string, string][] }[] = [
  { title: 'Create', items: [['State(n, noise=None)', 'n qubits, all in |0⟩'], ['s.initialize_state([0, 1, …])', 'start from a chosen basis state'], ['s.state', 'the state vector (2ⁿ amplitudes)']] },
  { title: 'Gates (2-qubit gates act on q, q+1)', items: [['s.apply_H_gate(q) · apply_X_gate · apply_S_gate', 'single-qubit gates'], ['s.apply_CNOT_gate(q) · apply_CNOT10_gate · apply_CH_gate · apply_SWAP_gate', 'two-qubit gates'], ['s.CY(q) · s.CZ(q) · s.CT(q) · s.CS(q)', 'controlled Y, Z, T, S'], ['s.apply_TOFFOLI_gate(q)', 'controls q, q+1; target q+2'], ['s.apply_custom_gate(U, n, q)', 'your own unitary matrix'], ['s.apply_controlled_U(U, n, c, t)', 'control and target on any qubits'], ['s.apply_gates_series(gates, targets, n)', 'combine gates into one matrix']] },
  { title: 'Measure', items: [['s.sample()', 'read bits, state unchanged'], ['s.projective_measurement()', 'Z-basis, all qubits'], ['s.measure_qubit_pm(q) · measure_qubits([…])', 'Z-basis, chosen qubits'], ['s.measure_pm_Hadamard(q)', 'X-basis: + or −'], ['s.measure_povm(State.trine_povm(), q)', 'three outcomes'], ['s.measure_weak(q, eps) · measure_continous(q, steps, dt, strength)', 'gentle and continuous'], ['s.measure_destructive(q) · measure_indirect(q, theta)', 'reset after / via a helper qubit'], ['s.measure_parity(q1, q2) · measure_bell(q)', 'equal or not / which Bell state']] },
  { title: 'Noise and mixed states', items: [['NoiseModel.transmon() · trapped_ion() · photonic() · neutral_atom() · spin_qubit()', 'ready-made hardware noise'], ['NoiseModel.task(p)', 'bit-flip and phase-flip with probability p'], ['s.compute_density_matrix(shots=None)', 'ρ, pure or averaged over shots'], ['s.purity(rho)', '1 = pure, < 1 = mixed']] },
  { title: 'Files', items: [['s.export_circuit(f) · import_circuit(f)', 'circuit as JSON'], ['s.export_gate(U, f) · import_gate(f)', 'one gate matrix as text']] },
  { title: 'Matrices', items: [['X_gate() Y_gate() Z_gate() H_gate() S_gate() T_gate()', 'single-qubit matrices to reuse']] },
];
