import { gateDef, type Placed } from './circuit';
import { evalPython } from './python';

export type CodeId = 'bit' | 'phase';
export type Pauli = 'I' | 'X' | 'Y' | 'Z';
export const CODES: { id: CodeId; name: string; python: string; gate: Pauli }[] = [
  { id: 'bit', name: 'Bit-flip code', python: 'BitFlipCode()', gate: 'X' },
  { id: 'phase', name: 'Phase-flip code', python: 'PhaseFlipCode()', gate: 'Z' },
];
export const COPIES = ['a', 'b', 'c'];
export const CORRECTED: Record<string, number | null> = { '00': null, 10: 0, 11: 1, '01': 2 };
export const NOISE_LEVELS = Array.from({ length: 11 }, (_, i) => i / 20);

export interface CorrectionSettings { code: CodeId | null; qubits: number[]; error: string }
export const DEFAULT_CORRECTION: CorrectionSettings = { code: null, qubits: [], error: 'IXI' };

export const protectedQubits = (settings: CorrectionSettings, nq: number) => {
  const chosen = settings.qubits.filter((q) => q < nq);
  return !settings.code ? [] : chosen.length ? chosen : Array.from({ length: nq }, (_, q) => q);
};
export const protectionPython = (settings: CorrectionSettings, nq: number) => {
  const def = CODES.find((c) => c.id === settings.code);
  return def ? `s.protect_qubits(${def.python}, [${protectedQubits(settings, nq).join(', ')}])\n` : '';
};

export interface Syndrome { step: number; gate: string; qubit: number; probabilities: Record<string, number> }
export interface ErrorRow { error: string; results: { syndrome: string; correction: string; worst_fidelity: number; verdict: 'Corrected' | 'No damage' | 'Not corrected' }[] }
export type Comparison = Record<string, number[]>;

export const stepNames = (gates: Placed[]) => [...gates].sort((a, b) => a.col - b.col || a.q - b.q).map((g) => {
  const name = g.gate === 'ERROR' ? 'Error ' + g.error : g.matrixName ? (g.gate === 'CU' ? 'C-' : '') + g.matrixName.replace('_gate', '') : gateDef(g.gate).label;
  const qubits = g.gate === 'CU' ? [g.control!, g.target!] : Array.from({ length: g.span }, (_, i) => g.q + i);
  return `${name} on ${qubits.map((q) => 'q' + q).join(', ')}`;
});

export const compareOnCircuit = (program: string, kind: string) => evalPython<Comparison>(`${program}
_comparison = compare_protection(s, [${NOISE_LEVELS.join(', ')}], error_types=["${kind}"])
json.dumps({name: values.tolist() for name, values in _comparison.fidelities["${kind}"].items()})`);

export const errorsOnCircuit = (program: string, qubit: number) => evalPython<ErrorRow[]>(`${program}
json.dumps(demonstrate_errors(circuit=s, qubit=${qubit}).rows)`);
