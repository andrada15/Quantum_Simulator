import type { Matrix } from './circuit';
import { evalPython } from './python';

export interface Analysis {
  rho: Matrix; purity: number; entropy: number; covariance: number[][];
  bloch: { qubit: number; vector: number[] }[];
}
export interface Tomography { rho: Matrix; fidelity: number }

export const MAX_SHOTS = 1_000_000;
export const SHOT_STEPS = [1, 3, 10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 300000, 1000000];
const REPEATS = 30;

const withState = (rho: Matrix) => `import json
def _mat(m): return {'re': np.real(m).tolist(), 'im': np.imag(m).tolist()}
_m = json.loads('${JSON.stringify(rho)}')
_rho = np.array(_m['re']) + 1j * np.array(_m['im'])
`;

export function analyse(rho: Matrix, qubits: number[]): Promise<Analysis> {
  return evalPython(withState(rho) + `_red = reduced_density_matrix(_rho, [${qubits.join(', ')}])
json.dumps({
    'rho': _mat(_red),
    'purity': float(State(1).purity(_red)),
    'entropy': float(vonNeumann_entropy(_red)),
    'covariance': pauli_covariance_matrix(_red).tolist(),
    'bloch': [{'qubit': q, 'vector': bloch_vector(reduced_density_matrix(_rho, [q])).tolist()} for q in [${qubits.join(', ')}]],
})`);
}

export function tomography(rho: Matrix, shots: number): Promise<Tomography> {
  return evalPython(withState(rho) + `_rec = reconstruct_density_matrix(measure_all_bases(_rho, ${shots}))
json.dumps({'rho': _mat(_rec), 'fidelity': float(fidelity(_rho, _rec))})`);
}

export function tomographyError(rho: Matrix, shots: number): Promise<number> {
  return evalPython(withState(rho) + `json.dumps(float(tomography_errors(_rho, [${shots}], ${REPEATS})[0]))`);
}

export const basisLabels = (n: number) => Array.from({ length: 2 ** n }, (_, i) => i.toString(2).padStart(n, '0'));
