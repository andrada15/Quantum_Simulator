import numpy as np

from .state import State


class _DensityMatrixState(State):
    def initialize_state(self, qubit_values):
        super().initialize_state(qubit_values)
        self.density_matrix = np.outer(self.state, self.state.conj())

    def _apply_unitary(self, U):
        self.density_matrix = U @ self.density_matrix @ U.conj().T

    def _transform_qubit(self, operators, qubit):
        tensor = self.density_matrix.reshape([2] * (2 * self.n_qubits))
        column_axis = self.n_qubits + qubit
        total = np.zeros_like(tensor)
        for operator in operators:
            term = np.moveaxis(np.tensordot(operator, tensor, axes = ([1], [qubit])), 0, qubit)
            total += np.moveaxis(np.tensordot(operator.conj(), term, axes = ([1], [column_axis])), 0, column_axis)
        return total.reshape(self.density_matrix.shape)

    def _kraus_on_qubit(self, operators, qubit):
        self.density_matrix = self._transform_qubit(operators, qubit)

    def _correct_qubit(self, data_channels, qubit, gate_name):
        outcomes = {syndrome: self._transform_qubit(operators, qubit)
                    for syndrome, operators in self.correction_code.logical_channels(data_channels).items()}
        self.density_matrix = sum(outcomes.values())
        self._record_syndrome(gate_name, qubit, {syndrome: max(0.0, float(np.trace(outcome).real))
                                                 for syndrome, outcome in outcomes.items()})

    def readout(self, qubits = None):
        if self.noise is None:
            return
        projectors = [np.diag([1, 0]).astype(complex), np.diag([0, 1]).astype(complex)]
        for qubit in range(self.n_qubits) if qubits is None else qubits:
            self._kraus_on_qubit(projectors, qubit)


class EvolutionStatistics:
    def __init__(self, method, shots, density_matrix, ideal_state, noisy_probabilities, uncertainties,
                 read_probabilities, read_counts, syndrome_results = ()):
        self.method = method
        self.shots = shots
        self.density_matrix = density_matrix
        self.n_qubits = int(np.log2(len(ideal_state)))
        self.states = [format(index, f"0{self.n_qubits}b") for index in range(len(ideal_state))]
        self.ideal_probabilities = np.abs(ideal_state) ** 2
        self.noisy_probabilities = noisy_probabilities
        self.uncertainties = uncertainties
        self.read_probabilities = read_probabilities
        self.read_counts = read_counts
        self.syndrome_results = list(syndrome_results)
        self.fidelity = float(np.vdot(ideal_state, density_matrix @ ideal_state).real)
        self.purity = float(np.trace(density_matrix @ density_matrix).real)

    def show_table(self, max_rows = 16):
        from .plotting import show_statistics_table
        show_statistics_table(self, max_rows)

    def _repr_html_(self):
        from .plotting import statistics_table_html
        return statistics_table_html(self)

    def __repr__(self):
        from .plotting import statistics_table_text
        return statistics_table_text(self)


def _replay_circuit(state, noise, state_class = State):
    run = state_class(state.n_qubits, noise)
    run.correction_code, run.protected_qubits = state.correction_code, state.protected_qubits
    run.initialize_state(state.initial_values)
    run.run_ops(state.circuit)
    return run

def _ideal_state(state):
    run = State(state.n_qubits)
    run.initialize_state(state.initial_values)
    run.run_ops([operation for operation in state.circuit if operation["gate"] != "ERROR"])
    return run.state

def simulate_noisy_evolution(state, method = "density_matrix", shots = 1000):
    if method not in ("density_matrix", "trajectories"):
        raise ValueError(f"Unknown method: {method}. Available: density_matrix, trajectories")

    ideal_state = _ideal_state(state)
    dimension = 2 ** state.n_qubits

    if method == "density_matrix":
        run = _replay_circuit(state, state.noise, _DensityMatrixState)
        density_matrix = run.density_matrix
        noisy_probabilities = np.clip(np.diag(density_matrix).real, 0, None)
        read_probabilities = noisy_probabilities
        if state.noise is not None:
            read_probabilities = state.noise.add_readout_error(noisy_probabilities, range(state.n_qubits))
        return EvolutionStatistics(method, None, density_matrix, ideal_state, noisy_probabilities, None,
                                   read_probabilities, None, run.syndrome_results)

    if shots < 2:
        raise ValueError("The number of shots must be at least 2")

    density_matrix = np.zeros((dimension, dimension), dtype = complex)
    squared_probabilities = np.zeros(dimension)
    read_counts = np.zeros(dimension, dtype = int)
    syndrome_results = None
    for _ in range(shots):
        run = _replay_circuit(state, state.noise)
        density_matrix += np.outer(run.state, run.state.conj())
        squared_probabilities += np.abs(run.state) ** 4
        read_counts[int(run.readout()["result"], 2)] += 1
        if syndrome_results is None:
            syndrome_results = run.syndrome_results
        else:
            for total, result in zip(syndrome_results, run.syndrome_results):
                for syndrome, value in result["probabilities"].items():
                    total["probabilities"][syndrome] += value

    for total in syndrome_results:
        total["probabilities"] = {syndrome: value / shots for syndrome, value in total["probabilities"].items()}

    density_matrix /= shots
    noisy_probabilities = np.diag(density_matrix).real
    variances = np.clip(squared_probabilities / shots - noisy_probabilities ** 2, 0, None)
    uncertainties = np.sqrt(variances / (shots - 1))
    return EvolutionStatistics(method, shots, density_matrix, ideal_state, noisy_probabilities, uncertainties,
                               read_counts / shots, read_counts, syndrome_results)
