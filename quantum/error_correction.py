from itertools import product

import numpy as np

from .evolution import _DensityMatrixState, _ideal_state
from .noise import NoiseModel
from .state import State
from .tomography import PAULI, reduced_density_matrix


REFERENCE_STATES = [np.array(state) / np.linalg.norm(state)
                    for state in ([1, 0], [0, 1], [1, 1], [1, -1], [1, 1j], [1, -1j])]

ERROR_WEIGHTS = {"Bit flip": {"X": 1}, "Phase flip": {"Z": 1}, "Depolarizing": {"X": 1 / 3, "Y": 1 / 3, "Z": 1 / 3}}

DEMONSTRATED_ERRORS = ["III", "XII", "IXI", "IIX", "ZII", "IZI", "IIZ", "YII", "XZI", "XXI", "ZZI", "XXX", "ZZZ"]


def _pauli_weights(channels):
    operators = [np.eye(2, dtype = complex)]
    for channel in channels:
        operators = [operator @ previous for operator in channel for previous in operators]
        if len(operators) > 4:
            vectors = np.array(operators).reshape(-1, 4)
            operators = _kraus_from_matrix(vectors.T @ vectors.conj())
    coefficients = np.array([[np.trace(pauli @ operator) / 2 for pauli in PAULI.values()] for operator in operators])
    return coefficients.T @ coefficients.conj()

def _kraus_from_matrix(matrix):
    values, vectors = np.linalg.eigh(matrix)
    return [np.sqrt(value) * vector.reshape(2, 2) for value, vector in zip(values, vectors.T) if value > 1e-15]


class BitFlipCode:
    name = "Bit-flip code"
    correction_gate = "X"
    data_qubits = [0, 1, 2]
    syndrome_qubits = [3, 4]
    corrected_qubits = {"00": None, "10": 0, "11": 1, "01": 2}

    def change_basis(self, state):
        pass

    def encode(self, state):
        state.apply_controlled_U(PAULI["X"], 1, 0, 1)
        state.apply_controlled_U(PAULI["X"], 1, 0, 2)
        self.change_basis(state)

    def extract_syndrome(self, state):
        self.change_basis(state)
        for data_qubit, syndrome_qubit in [(0, 3), (1, 3), (1, 4), (2, 4)]:
            state.apply_controlled_U(PAULI["X"], 1, data_qubit, syndrome_qubit)
        self.change_basis(state)
        return state.readout(self.syndrome_qubits)["result"]

    def correct(self, state, syndrome):
        qubit = self.corrected_qubits[syndrome]
        if qubit is not None:
            state.apply_gate(PAULI[self.correction_gate], 1, qubit)
        return qubit

    def decode(self, state):
        self.change_basis(state)
        state.apply_controlled_U(PAULI["X"], 1, 0, 2)
        state.apply_controlled_U(PAULI["X"], 1, 0, 1)

    def error_responses(self):
        if "_error_responses" not in type(self).__dict__:
            syndromes, responses = [], []
            for error in product(PAULI, repeat = 3):
                response = np.zeros((2, 2), dtype = complex)
                for value in (0, 1):
                    state = State(5, NoiseModel())
                    state.initialize_state([value, 0, 0, 0, 0])
                    self.encode(state)
                    _apply_error(state, error)
                    syndrome = self.extract_syndrome(state)
                    self.correct(state, syndrome)
                    self.decode(state)
                    response[:, value] = state.state[[int(syndrome, 2), 16 + int(syndrome, 2)]]
                syndromes.append(syndrome)
                responses.append(response)
            type(self)._error_responses = np.array(syndromes), np.array(responses)
            type(self)._logical_channels = {}
        return self._error_responses

    def logical_channels(self, data_channels):
        syndromes, responses = self.error_responses()
        key = tuple(tuple(np.array(channel).tobytes() for channel in channels) for channels in data_channels)
        if key not in self._logical_channels:
            first, second, third = [_pauli_weights(channels) for channels in data_channels]
            weights = np.kron(np.kron(first, second), third)
            self._logical_channels[key] = {}
            for syndrome in self.corrected_qubits:
                chosen = np.flatnonzero(syndromes == syndrome)
                vectors = responses[chosen].reshape(-1, 4)
                matrix = vectors.T @ weights[np.ix_(chosen, chosen)] @ vectors.conj()
                self._logical_channels[key][syndrome] = _kraus_from_matrix(matrix)
        return self._logical_channels[key]


class PhaseFlipCode(BitFlipCode):
    name = "Phase-flip code"
    correction_gate = "Z"

    def change_basis(self, state):
        for qubit in self.data_qubits:
            state.apply_H_gate(qubit)


def random_input_state():
    state = np.random.normal(size = 2) + 1j * np.random.normal(size = 2)
    return state / np.linalg.norm(state)

def _check_input_state(input_state):
    input_state = np.array(input_state, dtype = complex)
    if input_state.shape != (2,) or not np.isfinite(input_state).all() or np.linalg.norm(input_state) < 1e-12:
        raise ValueError("The input state must have 2 amplitudes, not both 0")
    return input_state / np.linalg.norm(input_state)

def _apply_error(state, error):
    for qubit, pauli in enumerate(error):
        state.apply_gate_no_noise(PAULI[pauli], 1, qubit)

def _output_fidelity(state, input_state):
    output = reduced_density_matrix(state.state, [0])
    return output, float(np.vdot(input_state, output @ input_state).real)

def run_error_correction(code, input_state, error = "III", gate_noise = None):
    input_state = _check_input_state(input_state)
    if len(error) != 3 or not set(error) <= set(PAULI):
        raise ValueError("The error must have 3 letters from I, X, Y, Z, one for each data qubit (for example XII)")

    state = State(5, NoiseModel() if gate_noise is None else gate_noise)
    state.state = np.kron(input_state, state.state[:16])

    code.encode(state)
    _apply_error(state, error)
    syndrome = code.extract_syndrome(state)
    corrected_qubit = code.correct(state, syndrome)
    code.decode(state)

    output, fidelity = _output_fidelity(state, input_state)
    return {"error": error,
            "syndrome": syndrome,
            "corrected_qubit": corrected_qubit,
            "output_density_matrix": output,
            "fidelity": fidelity}

def run_unprotected(input_state, error = "I"):
    input_state = _check_input_state(input_state)
    if len(error) != 1 or error not in PAULI:
        raise ValueError("The error must be one letter: I, X, Y or Z")

    state = State(1)
    state.state = input_state
    _apply_error(state, error)
    return _output_fidelity(state, input_state)[1]


def _circuit_run(circuit, operations, code = None, qubits = (), noise = None):
    run = _DensityMatrixState(circuit.n_qubits, noise)
    run.correction_code, run.protected_qubits = code, list(qubits)
    run.initialize_state(circuit.initial_values)
    run.run_ops(operations)
    return run

def _circuit_fidelity(run, ideal_state):
    return float(np.vdot(ideal_state, run.density_matrix @ ideal_state).real)

def _operations_without_errors(circuit):
    return [operation for operation in circuit.circuit if operation["gate"] != "ERROR"]


class ErrorDemonstration:
    def __init__(self, codes, rows, circuit_qubit = None):
        self.codes = codes
        self.rows = rows
        self.circuit_qubit = circuit_qubit

    def show_table(self):
        from .plotting import show_table
        show_table(self)

    def _repr_html_(self):
        from .plotting import demonstration_table_html
        return demonstration_table_html(self)

    def __repr__(self):
        from .plotting import demonstration_table_text
        return demonstration_table_text(self)


def _test_error(code, error, circuit, qubit):
    if circuit is None:
        runs = [run_error_correction(code, input_state, error) for input_state in REFERENCE_STATES]
        return runs[0]["syndrome"], min(run["fidelity"] for run in runs)
    operations = _operations_without_errors(circuit) + [{"gate": "ERROR", "target": qubit, "error": error}]
    run = _circuit_run(circuit, operations, code, [qubit])
    probabilities = run.syndrome_results[-1]["probabilities"]
    return max(probabilities, key = probabilities.get), _circuit_fidelity(run, _ideal_state(circuit))

def demonstrate_errors(errors = DEMONSTRATED_ERRORS, circuit = None, qubit = 0):
    codes = [BitFlipCode(), PhaseFlipCode()]
    rows = []
    for error in errors:
        results = []
        for code in codes:
            syndrome, worst_fidelity = _test_error(code, error, circuit, qubit)
            corrected_qubit = code.corrected_qubits[syndrome]
            if worst_fidelity < 1 - 1e-9:
                verdict = "Not corrected"
            else:
                verdict = "No damage" if corrected_qubit is None else "Corrected"
            results.append({"syndrome": syndrome,
                            "correction": "none" if corrected_qubit is None
                            else f"{code.correction_gate} on qubit {corrected_qubit}",
                            "worst_fidelity": worst_fidelity,
                            "verdict": verdict})
        rows.append({"error": error, "results": results})
    return ErrorDemonstration([code.name for code in codes], rows, None if circuit is None else qubit)


class ProtectionComparison:
    def __init__(self, error_probabilities, fidelities, n_input_states, protected_qubits = None):
        self.error_probabilities = error_probabilities
        self.fidelities = fidelities
        self.n_input_states = n_input_states
        self.protected_qubits = protected_qubits

    def show_table(self):
        from .plotting import show_table
        show_table(self)

    def plot(self):
        from .plotting import plot_protection_comparison
        plot_protection_comparison(self)

    def _repr_html_(self):
        from .plotting import comparison_table_html
        return comparison_table_html(self)

    def __repr__(self):
        from .plotting import comparison_table_text
        return comparison_table_text(self)


def _average_fidelities(error_fidelities, weights, error_probabilities):
    total = np.zeros(len(error_probabilities))
    for error, fidelity in error_fidelities.items():
        chance = np.ones(len(error_probabilities))
        for pauli in error:
            chance = chance * (1 - error_probabilities if pauli == "I" else error_probabilities * weights.get(pauli, 0))
        total += chance * fidelity
    return total

def _error_noise(error_type, probability):
    if error_type == "Bit flip":
        return NoiseModel(bit_flip_probability = probability)
    if error_type == "Phase flip":
        return NoiseModel(phase_flip_probability = probability)
    return NoiseModel(single_qubit_depolarizing_probability = probability,
                      multi_qubit_depolarizing_probability = probability)

def _compare_on_circuit(circuit, error_probabilities, qubits, error_types):
    if qubits is None:
        qubits = circuit.protected_qubits or range(circuit.n_qubits)
    qubits = [int(qubit) for qubit in np.atleast_1d(qubits)]
    operations, ideal_state = _operations_without_errors(circuit), _ideal_state(circuit)
    fidelities = {}
    for error_type in error_types:
        fidelities[error_type] = {}
        for name, code in [("Unprotected", None), *[(code.name, code) for code in (BitFlipCode(), PhaseFlipCode())]]:
            fidelities[error_type][name] = np.array(
                [_circuit_fidelity(_circuit_run(circuit, operations, code, [] if code is None else qubits,
                                                _error_noise(error_type, probability)), ideal_state)
                 for probability in error_probabilities])
    return ProtectionComparison(error_probabilities, fidelities, None, qubits)

def compare_protection(input_states = None, error_probabilities = (0.01, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5), qubits = None,
                       error_types = tuple(ERROR_WEIGHTS)):
    error_probabilities = np.atleast_1d(np.array(error_probabilities, dtype = float))
    if len(error_probabilities) == 0 or not np.all((error_probabilities >= 0) & (error_probabilities <= 1)):
        raise ValueError("The error probabilities must be between 0 and 1")

    if not set(error_types) <= set(ERROR_WEIGHTS):
        raise ValueError(f"Unknown error types: {error_types}. Available: {', '.join(ERROR_WEIGHTS)}")
    if isinstance(input_states, State):
        return _compare_on_circuit(input_states, error_probabilities, qubits, error_types)

    given_states = REFERENCE_STATES if input_states is None else np.atleast_2d(input_states)
    states = [_check_input_state(input_state) for input_state in given_states]
    if len(states) == 0:
        raise ValueError("Give at least one input state")

    error_fidelities = {"Unprotected": {pauli: np.mean([run_unprotected(state, pauli) for state in states])
                                        for pauli in PAULI}}
    for code in (BitFlipCode(), PhaseFlipCode()):
        error_fidelities[code.name] = {
            "".join(error): np.mean([run_error_correction(code, state, "".join(error))["fidelity"] for state in states])
            for error in product(PAULI, repeat = 3)}

    fidelities = {error_type: {name: _average_fidelities(values, weights, error_probabilities)
                               for name, values in error_fidelities.items()}
                  for error_type, weights in ERROR_WEIGHTS.items() if error_type in error_types}
    return ProtectionComparison(error_probabilities, fidelities, None if input_states is None else len(states))
