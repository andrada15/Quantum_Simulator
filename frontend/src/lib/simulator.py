# Quantum simulator — the code of the quantum/ package in one file, for the web app.
# Plotting helpers (matplotlib) and the notebook tests are left out; the web app draws its own charts.

import numpy as np
try:
    import matplotlib.pyplot as plt  # only used in the notebook
except ImportError:
    plt = None
import random
import json
from itertools import product


# TODO: Create a variable named 'complex_var' with the complex value 3 + 4j
complex_var = 3 + 4j

# TODO: Create a numpy array named 'array_var' with values 1, 2, 3, 4
array_var = np.array([1, 2, 3, 4])

# TODO: Create a 2x2 numpy matrix named 'real_matrix' with real values:
# [[1, 2], 
#  [3, 4]]
real_matrix = np.array([[1, 2], [3, 4]])

# TODO: Create a 2x2 numpy matrix named 'complex_matrix' with complex values:
# [[1 + 1j, 2 + 2j], 
#  [3 + 3j, 4 + 4j]]
complex_matrix = np.array([[1 + 1j, 2 + 2j], [3 + 3j, 4 + 4j]])

# TODO: Add 'real_matrix' and 'complex_matrix' and store the result in 'result_matrix'
result_matrix = np.sum([real_matrix, complex_matrix], axis = 0)

# TODO: Create a variable named 'angle' with the value of pi/2. Use numpy to get the value of pi.
angle = np.pi / 2

# TODO: Check whether 'angle' is approximately equal to 1.5708 (hint: use numpy's 'isclose' function)
# Store the result in 'is_approx_equal'
is_approx_equal = np.isclose(angle, 1.5708)

def is_valid_state(state):
    sum = 0
    for i in state:
        sum += np.abs(i) ** 2
    print(sum)
    if np.allclose(sum, 1):
        return True
    return False


#GATES DEFINED
def X_gate():
    return np.array([[0, 1], [1, 0]])

def Y_gate():
    return np.array([[0, -1j], [1j, 0]])

def Z_gate():
    return np.array([[1, 0], [0, -1]])

def H_gate():
    return np.array([[1 / np.sqrt(2), 1 / np.sqrt(2)], [1 / np.sqrt(2), -1 / np.sqrt(2)]])

def S_gate():
    return np.array([[1, 0], [0, 1j]])

def T_gate():
    return np.array([[1, 0], [0, np.exp(1j * np.pi / 4)]])


#FUNCTIONS DEFINITION

def compute_determinant(gate):
    return np.linalg.det(gate)

def compute_transpose(matrix):
    return np.transpose(matrix)

def compute_adjoint(matrix):
    return np.conj(matrix).T

def add_gates(gate_list):
    return np.sum(gate_list, axis = 0)

def multiply_gates(gates):
    return np.linalg.multi_dot(gates)

def multiply_constant(matrix, constant):
    return constant * matrix

def compute_rank(matrix):
    return np.linalg.matrix_rank(matrix)

def is_valid_gate(gate):
    return np.allclose(gate @ (np.conj(gate).T), np.eye(len(gate)))

def get_eigen(gate):
    eigenvalues, eigenvectors = np.linalg.eig(gate)
    return eigenvalues, eigenvectors


#SCHIMBARI DE BAZA DIN CEA COMPUTATIONALA IN HADAMARD

def computational_to_plus_minus(state):
    return H_gate() @ state

def plus_minus_to_computational(state):
    return H_gate() @ state

##########################################

def apply_gate(state, gate):
    return gate @ state


#MASURATORI IN BAZA COMPUTATIONALA

def measure_computational(state):
    alpha = state[0]
    p0 = np.abs(alpha) ** 2
        
    if np.random.random() < p0:
        return 0

    return 1

#MASURATORI IN BAZA HADAMARD
def measure_plus_minus(state):
    alpha, beta = state[0], state[1]

    probs = np.abs(alpha + beta) ** 2 / 2

    if np.random.random() < probs:
        return '+'
    
    return '-'


# Canalele de zgomot (operatori Kraus) si modelele de zgomot pentru diferite platforme hardware.

IDENTITY = np.eye(2, dtype=complex)
PAULI_X = np.array([[0, 1], [1, 0]], dtype=complex)
PAULI_Y = np.array([[0, -1j], [1j, 0]], dtype=complex)
PAULI_Z = np.array([[1, 0], [0, -1]], dtype=complex)

def bit_flip(probability):
    return [np.sqrt(1 - probability) * IDENTITY, np.sqrt(probability) * PAULI_X]

def phase_flip(probability):
    return [np.sqrt(1 - probability) * IDENTITY, np.sqrt(probability) * PAULI_Z]

def depolarizing(probability):
    return [np.sqrt(1 - probability) * IDENTITY] + [np.sqrt(probability / 3) * pauli for pauli in (PAULI_X, PAULI_Y, PAULI_Z)]

def amplitude_damping(decay_probability):
    return [np.array([[1, 0], [0, np.sqrt(1 - decay_probability)]], dtype=complex),
            np.array([[0, np.sqrt(decay_probability)], [0, 0]], dtype=complex)]

def phase_damping(dephasing_probability):
    return [np.array([[1, 0], [0, np.sqrt(1 - dephasing_probability)]], dtype=complex),
            np.array([[0, 0], [0, np.sqrt(dephasing_probability)]], dtype=complex)]

def idle_channels(duration, relaxation_time, coherence_time):
    channels = []
    if np.isfinite(relaxation_time):
        channels.append(amplitude_damping(1 - np.exp(-duration / relaxation_time)))
    relaxation_part = 1 / (2 * relaxation_time) if np.isfinite(relaxation_time) else 0
    pure_dephasing_rate = 1 / coherence_time - relaxation_part
    if pure_dephasing_rate > 1e-12:
        channels.append(phase_damping(1 - np.exp(-2 * duration * pure_dephasing_rate)))
    return channels


class NoiseModel:
    PROBABILITY_NAMES = ("bit_flip_probability", "phase_flip_probability",
                         "single_qubit_depolarizing_probability", "multi_qubit_depolarizing_probability",
                         "loss_probability", "readout_error_probability")
    TIME_NAMES = ("relaxation_time", "coherence_time")
    DURATION_NAMES = ("single_qubit_gate_duration", "multi_qubit_gate_duration")
    PARAMETER_NAMES = PROBABILITY_NAMES + TIME_NAMES + DURATION_NAMES + ("over_rotation_angle",)

    def __init__(self, name="custom", bit_flip_probability=0.0, phase_flip_probability=0.0,
                 single_qubit_depolarizing_probability=0.0, multi_qubit_depolarizing_probability=0.0,
                 loss_probability=0.0, relaxation_time=np.inf, coherence_time=np.inf,
                 single_qubit_gate_duration=0.0, multi_qubit_gate_duration=0.0,
                 readout_error_probability=0.0, over_rotation_angle=0.0):
        self.name = name
        self.bit_flip_probability, self.phase_flip_probability = bit_flip_probability, phase_flip_probability
        self.single_qubit_depolarizing_probability = single_qubit_depolarizing_probability
        self.multi_qubit_depolarizing_probability = multi_qubit_depolarizing_probability
        self.loss_probability = loss_probability
        self.relaxation_time, self.coherence_time = relaxation_time, coherence_time
        self.single_qubit_gate_duration, self.multi_qubit_gate_duration = single_qubit_gate_duration, multi_qubit_gate_duration
        self.readout_error_probability = readout_error_probability
        self.over_rotation_angle = over_rotation_angle
        self.assignments = []
        self._check_parameters(self._general_parameters())
        self._check_times(self._general_parameters())

    def _general_parameters(self):
        return {parameter: getattr(self, parameter) for parameter in self.PARAMETER_NAMES}

    @classmethod
    def _check_parameters(cls, parameters):
        for parameter, value in parameters.items():
            if parameter not in cls.PARAMETER_NAMES:
                raise ValueError(f"Unknown noise parameter: {parameter}. Available: {', '.join(cls.PARAMETER_NAMES)}")
            if parameter in cls.PROBABILITY_NAMES and not 0 <= value <= 1:
                raise ValueError(f"{parameter} must be between 0 and 1, got {value}")
            if parameter in cls.TIME_NAMES and not value > 0:
                raise ValueError(f"{parameter} must be positive, got {value}")
            if parameter in cls.DURATION_NAMES and not 0 <= value < np.inf:
                raise ValueError(f"{parameter} must be finite and not negative, got {value}")

    @staticmethod
    def _check_times(parameters):
        if parameters["coherence_time"] > 2 * parameters["relaxation_time"]:
            raise ValueError("coherence_time (T2) cannot be larger than 2 * relaxation_time (T1); "
                             f"got T2 = {parameters['coherence_time']}, T1 = {parameters['relaxation_time']}")

    def change_noise(self, **parameters):
        self._check_parameters(parameters)
        self._check_times({**self._general_parameters(), **parameters})
        for parameter, value in parameters.items():
            setattr(self, parameter, value)
        return self

    def assign_noise(self, qubits=None, gates=None, **parameters):

        if not parameters:
            raise ValueError("Give at least one noise parameter to assign")
        self._check_parameters(parameters)
        if gates is not None and "readout_error_probability" in parameters:
            raise ValueError("readout_error_probability belongs to qubits, not to gates; assign it without gates")

        if qubits is not None:
            qubits = {int(qubit) for qubit in np.atleast_1d(qubits)}
            if any(qubit < 0 for qubit in qubits):
                raise ValueError("Qubit indices start at 0")
        if gates is not None:
            gates = {gates} if isinstance(gates, str) else set(gates)
            known_gates = set(State.NAMED_GATES) | {"CUSTOM", "CU"}
            if not gates <= known_gates:
                raise ValueError(f"Unknown gates: {sorted(gates - known_gates)}. Available: {sorted(known_gates)}")

        self.assignments.append({"qubits": qubits, "gates": gates, "parameters": parameters})
        return self

    def clear_assignments(self):
        self.assignments = []
        return self

    def parameters_for(self, gate_name, qubit, touched_qubits):
        parameters = self._general_parameters()
        for assignment in self.assignments:
            qubit_matches = assignment["qubits"] is None or qubit in assignment["qubits"]
            gate_matches = assignment["gates"] is None or (gate_name in assignment["gates"]
                                                           and qubit in touched_qubits)
            if qubit_matches and gate_matches:
                parameters.update(assignment["parameters"])
        self._check_times(parameters)
        return parameters

    def readout_error_for(self, qubit):
        return self.parameters_for("READOUT", qubit, [qubit])["readout_error_probability"]

    def add_readout_error(self, probabilities, qubits):
        probabilities = np.reshape(probabilities, [2] * len(qubits))
        for position, qubit in enumerate(qubits):
            error_probability = self.readout_error_for(qubit)
            probabilities = ((1 - error_probability) * probabilities
                             + error_probability * np.flip(probabilities, axis=position))
        return probabilities.reshape(-1)

    def gate_duration(self, gate_name, touched_qubits):
        duration_name = "multi_qubit_gate_duration" if len(touched_qubits) >= 2 else "single_qubit_gate_duration"
        return max(self.parameters_for(gate_name, qubit, touched_qubits)[duration_name] for qubit in touched_qubits)

    def channels_for(self, gate_name, qubit, touched_qubits):
        parameters = self.parameters_for(gate_name, qubit, touched_qubits)
        channels = []

        if qubit in touched_qubits:
            angle = parameters["over_rotation_angle"]
            if angle != 0:
                channels.append([np.diag([np.exp(-1j * angle / 2), np.exp(1j * angle / 2)])])
            if len(touched_qubits) >= 2:
                gate_error_probability = parameters["multi_qubit_depolarizing_probability"]
            else:
                gate_error_probability = parameters["single_qubit_depolarizing_probability"]
            if gate_error_probability > 0:
                channels.append(depolarizing(gate_error_probability))
            if parameters["loss_probability"] > 0:
                channels.append(amplitude_damping(parameters["loss_probability"]))

        if parameters["bit_flip_probability"] > 0:
            channels.append(bit_flip(parameters["bit_flip_probability"]))
        if parameters["phase_flip_probability"] > 0:
            channels.append(phase_flip(parameters["phase_flip_probability"]))

        channels += idle_channels(self.gate_duration(gate_name, touched_qubits),
                                  parameters["relaxation_time"], parameters["coherence_time"])
        return channels

    @classmethod
    def default(cls, **changes):
        return cls("default", single_qubit_depolarizing_probability=1e-3,
                   multi_qubit_depolarizing_probability=1e-2).change_noise(**changes)

    @classmethod
    def task(cls, probability, **changes):
        return cls("task", bit_flip_probability=probability,
                   phase_flip_probability=probability).change_noise(**changes)

    @classmethod
    def transmon(cls, **changes):
        return cls("transmon", single_qubit_depolarizing_probability=1e-3,
                   multi_qubit_depolarizing_probability=1e-2, relaxation_time=100e-6, coherence_time=80e-6,
                   single_qubit_gate_duration=30e-9, multi_qubit_gate_duration=250e-9,
                   readout_error_probability=0.02).change_noise(**changes)

    @classmethod
    def trapped_ion(cls, **changes):
        return cls("ion", single_qubit_depolarizing_probability=1e-4,
                   multi_qubit_depolarizing_probability=3e-3, relaxation_time=np.inf, coherence_time=1.0,
                   single_qubit_gate_duration=10e-6, multi_qubit_gate_duration=200e-6,
                   readout_error_probability=1e-3).change_noise(**changes)

    @classmethod
    def photonic(cls, **changes):
        return cls("photonic", loss_probability=0.02, multi_qubit_depolarizing_probability=0.05,
                   readout_error_probability=0.05).change_noise(**changes)

    @classmethod
    def neutral_atom(cls, **changes):
        return cls("neutral_atom", single_qubit_depolarizing_probability=5e-4,
                   multi_qubit_depolarizing_probability=5e-3, loss_probability=1e-3,
                   relaxation_time=10.0, coherence_time=1e-2,
                   single_qubit_gate_duration=1e-6, multi_qubit_gate_duration=250e-9,
                   readout_error_probability=0.005).change_noise(**changes)

    @classmethod
    def spin_qubit(cls, **changes):
        return cls("spin", single_qubit_depolarizing_probability=1e-3,
                   multi_qubit_depolarizing_probability=1e-2, relaxation_time=1e-3, coherence_time=2e-5,
                   single_qubit_gate_duration=100e-9, multi_qubit_gate_duration=200e-9,
                   readout_error_probability=0.01).change_noise(**changes)


# Simulatorul multi-qubit: clasa State cu porti, zgomot, masuratori, matrice de densitate si import/export de circuite.

#MULTI-QUBIT SIMULATOR
class State:
    def __init__(self, n_qubits, noise = None):
        # TODO task 2.1
        self.n_qubits = n_qubits
        self.state = np.zeros(2 ** n_qubits, dtype = complex)
        self.state[0] = 1
        self.custom_gates = {}
        self.noise = noise
        self.initial_values = [0] * n_qubits    # starea initiala a circuitului (pentru export)
        self.circuit = []                       # lista portilor aplicate (pentru export)
        self.readout_results = []
        self.correction_code = None
        self.protected_qubits = []
        self.syndrome_results = []
        self._recording = True

    def initialize_state(self, qubit_values):
        assert len(qubit_values) == self.n_qubits
        # TODO task 2.2
        state = np.array([1], dtype=complex)
        for q in qubit_values:
            qubit = np.array([1, 0]) if q == 0 else np.array([0, 1])
            state = np.kron(state, qubit)
        self.state = state
        self.initial_values = [int(q) for q in qubit_values]
        self.circuit = []
        self.readout_results = []
        self.syndrome_results = []

    def making_unitary_matrix(self, gate, n_gate, starting_qubit, total_qubits = None):
        if total_qubits is None:
            total_qubits = self.n_qubits
        before = np.eye(2 ** starting_qubit)
        after = np.eye(2 ** (total_qubits - starting_qubit - n_gate))
        U = np.kron(np.kron(before, gate), after)
        return U
    
    def _apply_unitary(self, U):
        self.state = U @ self.state

    def apply_gate_no_noise(self, gate, n_gate, starting_qubit):
        # TODO task 2.3
        U = self.making_unitary_matrix(gate, n_gate, starting_qubit)
        self._apply_unitary(U)

    def apply_gate_with_noise(self, gate, n_gate, starting_qubit, name = None):
        U = self.making_unitary_matrix(gate, n_gate, starting_qubit)
        self._apply_unitary(U)
        self.apply_noise(list(range(starting_qubit, starting_qubit + n_gate)),
                         name if name is not None else "CUSTOM")
        
    def apply_gate(self, gate, n_gate, starting_qubit, name = None):
        if self.noise is None:
            self.apply_gate_no_noise(gate, n_gate, starting_qubit)
        else:
            self.apply_gate_with_noise(gate, n_gate, starting_qubit, name)

        if self._recording:
            op = {"gate": name if name is not None else "CUSTOM", "target": int(starting_qubit)}
            if name is None:
                op["n_qubits"] = int(n_gate)
                op["matrix"] = self._matrix_to_json(gate)
            self.circuit.append(op)

    def apply_H_gate(self, target_qubit):
        # TODO task 2.4
        H = 1 / np.sqrt(2) * np.array([[1, 1], [1, -1]])
        self.apply_gate(H, 1, target_qubit, name = "H")
    
    def apply_X_gate(self, target_qubit):
        # TODO task 2.4
        X = np.array([[0, 1], [1,0]])
        self.apply_gate(X, 1, target_qubit, name = "X")
    
    def apply_S_gate(self, target_qubit):
        # TODO task 2.4
        S = np.array([[1, 0], [0, 1j]])
        self.apply_gate(S, 1, target_qubit, name = "S")
    
    def apply_CNOT_gate(self, target_qubit):
        # TODO task 2.5
        CNOT = np.array([[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]])
        self.apply_gate(CNOT, 2, target_qubit, name = "CNOT")
    
    def apply_CH_gate(self, target_qubit):
        # TODO task 2.5
        CH = np.array([[1, 0, 0,0], [0, 1, 0, 0], [0, 0, 1 / np.sqrt(2), 1 / np.sqrt(2)], [0, 0, 1 / np.sqrt(2), -1 / np.sqrt(2)]])
        self.apply_gate(CH, 2, target_qubit, name = "CH")
    
    def apply_SWAP_gate(self, target_qubit):
        # TODO task 2.5
        SWAP = np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]])
        self.apply_gate(SWAP, 2, target_qubit, name = "SWAP")
    
    def apply_CNOT10_gate(self, target_qubit):
        # TODO task 2.5
        CNOT10 = np.array([[1,0,0,0], [0,0,0,1], [0,0,1,0], [0,1,0,0]])
        self.apply_gate(CNOT10, 2, target_qubit, name = "CNOT10")
    
    def apply_TOFFOLI_gate(self, target_qubit):
        # TODO task 2.5
        TOFFOLI = np.array([[1,0,0,0,0,0,0,0],
                           [0,1,0,0,0,0,0,0],
                           [0,0,1,0,0,0,0,0],
                           [0,0,0,1,0,0,0,0],
                           [0,0,0,0,1,0,0,0],
                           [0,0,0,0,0,1,0,0],
                           [0,0,0,0,0,0,0,1],
                           [0,0,0,0,0,0,1,0]])
        self.apply_gate(TOFFOLI, 3, target_qubit, name = "TOFFOLI")

    def CY(self, target_qubit):
        CY = np.array([[1,0,0,0],
                        [0,1,0,0],
                        [0,0,0,-1j],
                        [0,0,1j,0]])
        self.apply_gate(CY,2, target_qubit, name = "CY")
    
    def CZ(self, target_qubit):
        CZ = np.array([[1,0,0,0],
                        [0,1,0,0],
                        [0,0,1,0],
                        [0,0,0,-1]])
        self.apply_gate(CZ,2, target_qubit, name = "CZ")
    
    
    def CT(self, target_qubit):
        CT = np.array([[1,0,0,0],
                        [0,1,0,0],
                        [0,0,1,0],
                        [0,0,0,np.exp(1j * np.pi / 4)]])
        self.apply_gate(CT, 2, target_qubit, name = "CT")
    
    def CS(self, target_qubit):
        CS = np.array([[1,0,0,0],
                        [0,1,0,0],
                        [0,0,1,0],
                        [0,0,0,1j]])
        self.apply_gate(CS,2, target_qubit, name = "CS")
    
    #support for user-defined gates in matrix form
    def apply_custom_gate(self, gate, number_qubits, starting_qubit):
        self.apply_gate(gate, number_qubits, starting_qubit)
        

    #support for user-defined gates given as series of other defined gates
    def apply_gates_series(self, series_of_gates, target_qubits, total_qubits):
        assert len(series_of_gates) == len(target_qubits)
        final_matrix = np.eye(2 ** total_qubits, dtype = complex)
        for i in range(len(series_of_gates)):
            gate = series_of_gates[i]
            target = target_qubits[i]
            n_gate = int(np.log2(gate.shape[0]))
            U = self.making_unitary_matrix(gate, n_gate, target, total_qubits)
            final_matrix = U @ final_matrix
        return final_matrix 

    #support for controlled-U gate (where U is any already defined gate)
    #allow controlled gates to have the control and the target on any of the N qubit (not necessarily adjacent)
    def controlled_U_matrix(self, gate, n_gate, control_qubit, target_qubit, total_qubits = None):
        if total_qubits is None:
            total_qubits = self.n_qubits
        assert not (target_qubit <= control_qubit < target_qubit + n_gate), "the control qubit is also in the target_qubit"
        P0 = np.array([[1, 0], [0,0]], dtype = complex)
        P1 = np.array([[0,0], [0,1]], dtype = complex)
        term0 = self.making_unitary_matrix(P0, 1, control_qubit, total_qubits)
        term1 = (self.making_unitary_matrix(P1, 1, control_qubit, total_qubits)
             @ self.making_unitary_matrix(gate, n_gate, target_qubit, total_qubits))
        return term0 + term1

    def apply_controlled_U(self, gate, n_gate, control_qubit, target_qubit):
        U = self.controlled_U_matrix(gate, n_gate, control_qubit, target_qubit)
        self._apply_unitary(U)
        self.apply_noise([control_qubit] + list(range(target_qubit, target_qubit + n_gate)), "CU")
        if self._recording:
            self.circuit.append({"gate": "CU", "control": int(control_qubit), "target": int(target_qubit),
                                 "n_qubits": int(n_gate), "matrix": self._matrix_to_json(gate)})
        


    #support for user-defined gates export and import
    def export_gate(self, gate, filename):
        gate = np.asarray(gate, dtype = complex)
        np.savetxt(fname= filename, X = gate, fmt = '%.18e')

    @staticmethod
    def _check_gate(gate):
        if gate.ndim != 2 or gate.shape[0] != gate.shape[1]:
            raise ValueError("The matrix needs to be a square one")

        if gate.shape[0] < 2 or (gate.shape[0] & (gate.shape[0] - 1)) != 0:
            raise ValueError("The dimension needs to pe 2^n")

        if not np.allclose(gate @ gate.conj().T, np.eye(gate.shape[0])):
            raise ValueError("The matrix is not unitary")

    def import_gate(self, filename):
        gate = np.atleast_2d(np.loadtxt(filename, dtype = complex))
        self._check_gate(gate)
        return gate



   
    NAMED_GATES = {"H": "apply_H_gate", "X": "apply_X_gate", "S": "apply_S_gate",
                   "CNOT": "apply_CNOT_gate", "CH": "apply_CH_gate", "SWAP": "apply_SWAP_gate",
                   "CNOT10": "apply_CNOT10_gate", "TOFFOLI": "apply_TOFFOLI_gate",
                   "CY": "CY", "CZ": "CZ", "CT": "CT", "CS": "CS"}

    @staticmethod
    def _matrix_to_json(gate):
        gate = np.asarray(gate, dtype = complex)
        return {"re": gate.real.tolist(), "im": gate.imag.tolist()}

    @staticmethod
    def _matrix_from_json(data):
        gate = np.array(data["re"], dtype = complex) + 1j * np.array(data["im"], dtype = float)
        State._check_gate(gate)
        return gate

    def export_circuit(self, filename):
        data = {"n_qubits": self.n_qubits,
                "initial_state": self.initial_values,
                "gates": self.circuit}
        with open(filename, "w") as f:
            json.dump(data, f, indent = 2)

    def import_circuit(self, filename):
        with open(filename) as f:
            data = json.load(f)
        if data["n_qubits"] != self.n_qubits:
            raise ValueError(f"The circuit has {data['n_qubits']} qubits, the state has {self.n_qubits}")

        self.initialize_state(data.get("initial_state", [0] * self.n_qubits))
        self.run_ops(data["gates"])

    def run_ops(self, ops):
        for op in ops:
            name = op["gate"]
            if name in self.NAMED_GATES:
                getattr(self, self.NAMED_GATES[name])(op["target"])
            elif name == "CUSTOM":
                self.apply_custom_gate(self._matrix_from_json(op["matrix"]), op["n_qubits"], op["target"])
            elif name == "CU":
                self.apply_controlled_U(self._matrix_from_json(op["matrix"]), op["n_qubits"],
                                        op["control"], op["target"])
            elif name == "READOUT":
                self.readout(op["qubits"])
            elif name == "ERROR":
                self.apply_error(op["error"], op["target"])
            else:
                raise ValueError(f"Unknown gate: {name}")

    #support for computing the density matrix of a given state
    def compute_density_matrix(self, shots = None):
        # stare pura: rho = |psi><psi|  ->  rho[i, j] = psi[i] * conj(psi[j])
        if shots is None:
            return np.outer(self.state, self.state.conj())

        # stare mixta: rulam circuitul de 'shots' ori (cu zgomot) si facem media
        # rho = (1/N) * sum_k |psi_k><psi_k|
        rho = np.zeros((2 ** self.n_qubits, 2 ** self.n_qubits), dtype = complex)
        for _ in range(shots):
            run = State(self.n_qubits, self.noise)
            run.correction_code, run.protected_qubits = self.correction_code, self.protected_qubits
            run.initialize_state(self.initial_values)
            run.run_ops(self.circuit)
            rho += np.outer(run.state, run.state.conj())
        return rho / shots

    def purity(self, rho):
        # Tr(rho^2) = 1 pentru stare pura, < 1 pentru stare mixta
        return np.trace(rho @ rho).real


    #add ability to simulate quantum noise: random bit-flip (X-gate) and random phase
    #flip (Z-gate) for each qubit after each gate applied with probability p (configurable)
    def apply_noise(self, touched_qubits, gate_name):          # touched_qubits = qubitii atinsi de poarta
        if self.noise is None:
            return                                             # fara zgomot
        for qubit in range(self.n_qubits):                     # TOTI qubitii (cerinta: "for each qubit")
            channels = self.noise.channels_for(gate_name, qubit, touched_qubits)
            if qubit in self.protected_qubits:
                self._correct_qubit([channels] * 3, qubit, gate_name)
            else:
                for channel in channels:
                    self._kraus_on_qubit(channel, qubit)

    def protect_qubits(self, code, qubits = None):
        qubits = range(self.n_qubits) if qubits is None else np.atleast_1d(qubits)
        qubits = sorted({int(qubit) for qubit in qubits})
        if not all(0 <= qubit < self.n_qubits for qubit in qubits):
            raise ValueError(f"The qubits must be between 0 and {self.n_qubits - 1}, got {qubits}")
        if self.circuit:
            raise ValueError("Choose the protected qubits before the first gate")
        self.correction_code, self.protected_qubits = code, qubits
        return self

    def apply_error(self, error, qubit):
        paulis = {"I": IDENTITY, "X": PAULI_X, "Y": PAULI_Y, "Z": PAULI_Z}
        if len(error) != 3 or not set(error) <= set(paulis):
            raise ValueError("The error must have 3 letters from I, X, Y, Z, one for each qubit of the code (for example XII)")
        if not 0 <= qubit < self.n_qubits:
            raise ValueError(f"The qubit must be between 0 and {self.n_qubits - 1}, got {qubit}")

        if qubit in self.protected_qubits:
            self._correct_qubit([[[paulis[letter]]] for letter in error], qubit, "ERROR")
        else:
            first_error = next((letter for letter in error if letter != "I"), "I")
            self._kraus_on_qubit([paulis[first_error]], qubit)
        if self._recording:
            self.circuit.append({"gate": "ERROR", "target": int(qubit), "error": error})

    def _record_syndrome(self, gate_name, qubit, probabilities):
        self.syndrome_results.append({"step": len(self.circuit), "gate": gate_name, "qubit": int(qubit),
                                      "probabilities": probabilities})

    def _correct_qubit(self, data_channels, qubit, gate_name):
        logical_channels = self.correction_code.logical_channels(data_channels)
        choices = [(syndrome, operator) for syndrome, operators in logical_channels.items() for operator in operators]
        chosen = self._kraus_on_qubit([operator for _, operator in choices], qubit)
        self._record_syndrome(gate_name, qubit, {syndrome: float(syndrome == choices[chosen][0])
                                                 for syndrome in logical_channels})


    #add ability to compute the quantum fidelity between two states
    def sample(self):
        # TODO task 2.6
        probs = np.abs(self.state) ** 2
        index = np.random.choice(len(probs), p = probs)
        return [int(b) for b in format(index, f"0{self.n_qubits}b")]

    #this one is for measuring all the qubits
    def projective_measurement(self):
        # TODO task 2.7
        result = self.sample()
        index = int("".join(map(str, result)), 2)
        self.state = np.zeros_like(self.state)
        self.state[index] = 1
        return result

    def readout(self, qubits = None):
        if qubits is None:
            qubits = range(self.n_qubits)
        qubits = [int(qubit) for qubit in np.atleast_1d(qubits)]
        if not qubits or len(set(qubits)) != len(qubits) or not all(0 <= qubit < self.n_qubits for qubit in qubits):
            raise ValueError(f"The qubits must be different and between 0 and {self.n_qubits - 1}, got {qubits}")

        amplitudes = np.moveaxis(self.state.reshape([2] * self.n_qubits), qubits, range(len(qubits)))
        probabilities = (np.abs(amplitudes) ** 2).reshape(2 ** len(qubits), -1).sum(axis = 1)
        probabilities = probabilities / probabilities.sum()
        actual_index = np.random.choice(len(probabilities), p = probabilities)
        actual_bits = [int(bit) for bit in format(actual_index, f"0{len(qubits)}b")]
        read_bits = list(actual_bits)

        if self.noise is not None:
            collapsed = np.zeros_like(amplitudes)
            collapsed[tuple(actual_bits)] = amplitudes[tuple(actual_bits)]
            collapsed = np.moveaxis(collapsed, range(len(qubits)), qubits).reshape(-1)
            self.state = collapsed / np.linalg.norm(collapsed)

            for position, qubit in enumerate(qubits):
                if np.random.random() < self.noise.readout_error_for(qubit):
                    read_bits[position] = 1 - read_bits[position]
            probabilities = self.noise.add_readout_error(probabilities, qubits)

        read_index = int("".join(map(str, read_bits)), 2)
        output = {"qubits": qubits,
                  "result": "".join(map(str, read_bits)),
                  "probability": float(probabilities[read_index]),
                  "probabilities": {format(index, f"0{len(qubits)}b"): float(probability)
                                    for index, probability in enumerate(probabilities)},
                  "actual_result": "".join(map(str, actual_bits)),
                  "next_state": self.state.copy()}
        self.readout_results.append(output)
        if self._recording:
            self.circuit.append({"gate": "READOUT", "qubits": qubits})
        return output

    def apply_kraus(self, operators):
        dim = len(self.state)
        total = sum(K.conj().T @ K for K in operators)
        assert np.allclose(total, np.eye(dim))

        candidates = [K @ self.state for K in operators]
        probs = np.array([np.vdot(v, v).real for v in candidates])
        probs = probs / probs.sum()

        m = np.random.choice(len(operators), p = probs)
        self.state = candidates[m] / np.linalg.norm(candidates[m])

        return m

    def _kraus_on_qubit(self, ops, q):
        psi = self.state.reshape([2] * self.n_qubits)          
        cands = [np.moveaxis(np.tensordot(K, psi, axes=([1], [q])), 0, q).reshape(-1)
                for K in ops]                                 
        probs = np.array([np.vdot(c, c).real for c in cands])  
        probs /= probs.sum()                                   
        m = np.random.choice(len(ops), p=probs)                
        self.state = cands[m] / np.linalg.norm(cands[m])  
        return m

    def prob_qubit_is_one(self, qubit):
        P1 = np.array([[0, 0], [0, 1]], dtype = complex)
        U = self.making_unitary_matrix(P1, 1, qubit)

        return np.vdot(self.state, U @ self.state).real

    def measure_qubit_pm(self, qubit):
        P0 = np.array([[1, 0], [0, 0]], dtype = complex)
        P1 = np.array([[0, 0], [0, 1]], dtype = complex)
        ops = [self.making_unitary_matrix(P, 1, qubit) for P in (P0, P1)]
        return self.apply_kraus(ops)

    def measure_qubits(self, qubits):
        return [self.measure_qubit_pm(q) for q in qubits]

    def measure_pm_Hadamard(self, qubit):
        rec, self._recording = self._recording, False     # portile din masuratori nu intra in circuit
        self.apply_H_gate(qubit)
        b = self.measure_qubit_pm(qubit)
        self.apply_H_gate(qubit)
        self._recording = rec
        return '+' if b == 0 else '-'

    @staticmethod
    def trine_povm():
        E = []
        for m in range(3):
            theta = 2 * np.pi * m / 3
            phi = np.array([np.cos(theta / 2), np.sin(theta / 2)], dtype = complex)
            E.append((2/ 3) * np.outer(phi, phi.conj()))
        return E

    def measure_povm(self, E_list, qubit):
        ops = []
        for E in E_list:
            w, v = np.linalg.eigh(E)
            M = v @ np.diag(np.sqrt(np.clip(w, 0, None))) @ v.conj().T
            ops.append(self.making_unitary_matrix(M, 1, qubit))
        return self.apply_kraus(ops)

    def measure_weak(self, qubit, eps):
        assert 0 < eps <= 1
        a = np.sqrt((1 + eps) / 2)
        b = np.sqrt((1 - eps) / 2)
        Mp = np.diag([a, b]).astype(complex)
        Mm = np.diag([b, a]).astype(complex)
        ops = [self.making_unitary_matrix(M, 1, qubit) for M in (Mp, Mm)]
        return self.apply_kraus(ops)

    def measure_continous(self, qubit, steps, dt, strength):
        eps = min(1.0, np.sqrt(strength * dt))
        results, trajectory = [], []
        for _ in range(steps):
            results.append(self.measure_weak(qubit, eps))
            trajectory.append(self.prob_qubit_is_one(qubit))
        return results, trajectory

    def measure_destructive(self, qubit):
        b = self.measure_qubit_pm(qubit)
        if b == 1:
            rec, self._recording = self._recording, False
            self.apply_X_gate(qubit)
            self._recording = rec
        return b

    def measure_indirect(self, qubit, theta = np.pi):
        n = self.n_qubits
        full = np.kron(self.state, np.array([1, 0], dtype = complex))
        c, s = np.cos(theta / 2), np.sin(theta / 2)
        RY = np.array([[c, -s], [s, c]], dtype = complex)
        CU = self.controlled_U_matrix(RY, 1, qubit, n, total_qubits= n + 1)
        full = CU @ full
        p0 = np.sum(np.abs(full[0::2]) ** 2)
        b = int(np.random.rand() > p0)
        new = full[b::2]
        self.state = new / np.linalg.norm(new)
        return b

    def measure_parity(self, q1, q2):
        n = self.n_qubits
        idx = np.arange(2 ** n)
        b1 = (idx >> (n - 1 - q1)) & 1
        b2 = (idx >> (n - 1 - q2)) & 1
        even = (b1 == b2)
        P_even = np.diag(even.astype(complex))
        P_odd = np.diag((~even).astype(complex))
        return self.apply_kraus([P_even, P_odd])

    def measure_bell(self, q):
        rec, self._recording = self._recording, False
        self.apply_CNOT_gate(q)
        self.apply_H_gate(q)
        b0, b1 = self.measure_qubit_pm(q), self.measure_qubit_pm(q + 1)
        self.apply_H_gate(q)
        self.apply_CNOT_gate(q)
        self._recording = rec
        names = {(0, 0): "Phi+", (1, 0): "Phi-", (0, 1): "Psi+", (1, 1): "Psi-"} 
        return names[(b0, b1)]




    


#SCHIMBARE IN COORDONATE POLARE
def to_polar(state):
    theta = 2 * np.arccos(np.abs(state[0]))
    omega = np.angle(state[0])
    phi = np.angle(state[1]) - np.angle(state[0])
    return theta, phi, omega


#PROIECTII

# Proiectia standard: P = |psi><psi|, proiectorul pe starea data.
# Probabilitatea de a gasi starea rho in |psi> este Tr(P @ rho).
def projection(state):
    state = np.array(state, dtype = complex)
    state = state / np.linalg.norm(state)
    return np.outer(state, state.conj())

# Proiectia maximum likelihood estimation (MLE): primeste matricea densitate estimata din masuratori
# si intoarce cea mai apropiata matrice densitate fizica (valori proprii >= 0, urma 1).
# E buna la shoturi putine sau la stari pure: atunci zgomotul statistic scoate usor valori proprii
# negative (la starile pure, valorile proprii adevarate sunt deja 0), iar estimarea nu mai e o stare valida.
# E MLE exact doar pentru zgomot gaussian, egal pe toate masuratorile (algoritmul Smolin-Gambetta-Smith).
def mle_projection(rho):
    rho = np.array(rho, dtype = complex)
    rho = (rho + compute_adjoint(rho)) / 2                     # o facem hermitiana
    rho = rho / np.trace(rho).real                             # urma 1

    eigenvalues, eigenvectors = np.linalg.eigh(rho)            # valori proprii reale, crescatoare

    # de la cea mai mica: daca e negativa, o punem 0 si impartim deficitul la cele ramase
    deficit = 0
    n = len(eigenvalues)
    for i in range(n):
        remaining = n - i
        if eigenvalues[i] + deficit / remaining >= 0:
            eigenvalues[i:] += deficit / remaining
            break
        deficit += eigenvalues[i]
        eigenvalues[i] = 0

    return eigenvectors @ np.diag(eigenvalues) @ compute_adjoint(eigenvectors)


PAULI = {"I": np.eye(2), "X": X_gate(), "Y": Y_gate(), "Z": Z_gate()}

BASIS_ROTATION = {"X": H_gate(), "Y": H_gate() @ compute_adjoint(S_gate()), "Z": np.eye(2)}


def to_density_matrix(state):
    state = np.array(state, dtype = complex)
    rho = projection(state) if state.ndim == 1 else state
    dim = rho.shape[0]
    if rho.shape != (dim, dim) or dim < 2 or dim & (dim - 1) != 0:
        raise ValueError("The state must be a vector of size 2^n or a 2^n x 2^n density matrix")
    return rho

def number_of_qubits(rho):
    return int(np.log2(rho.shape[0]))

def kron_all(matrices):
    result = np.eye(1)
    for m in matrices:
        result = np.kron(result, m)
    return result


def vonNeumann_entropy(state):
    eigenvalues = np.linalg.eigvalsh(to_density_matrix(state))

    entropy = 0
    for i in eigenvalues:
        if i > 1e-12:
            entropy -= i * np.log(i)

    return entropy

def reduced_density_matrix(state, qubits):
    rho = to_density_matrix(state)
    n = number_of_qubits(rho)
    qubits = [int(q) for q in np.atleast_1d(qubits)]
    if len(qubits) == 0 or len(set(qubits)) != len(qubits) or not all(0 <= q < n for q in qubits):
        raise ValueError(f"The qubits must be distinct and between 0 and {n - 1}")

    order = qubits + [q for q in range(n) if q not in qubits]
    rho = rho.reshape([2] * (2 * n)).transpose(order + [n + q for q in order])

    keep, rest = 2 ** len(qubits), 2 ** (n - len(qubits))
    return np.einsum("ikjk->ij", rho.reshape(keep, rest, keep, rest))

def density_matrix_select_qubits(qubits, probabilities):
    if len(qubits) != len(probabilities):
        raise ValueError("The number of probabilities must be equal to the number of qubits given")
    if np.min(probabilities) < 0 or not np.isclose(np.sum(probabilities), 1):
        raise ValueError("The probabilities must be positive and sum to 1")

    density_matrix = 0
    for i, j in zip(qubits, probabilities):
        density_matrix += j * projection(i)

    return density_matrix

def bloch_vector(state):
    rho = to_density_matrix(state)
    if rho.shape != (2, 2):
        raise ValueError("The Bloch vector exists only for one qubit; use reduced_density_matrix first")
    return np.array([np.trace(rho @ PAULI[p]).real for p in "XYZ"])

def pauli_covariance_matrix(state):
    rho = to_density_matrix(state)
    n = number_of_qubits(rho)

    observables = []
    for q in range(n):
        for p in "XYZ":
            factors = [PAULI["I"]] * n
            factors[q] = PAULI[p]
            observables.append(kron_all(factors))

    means = [np.trace(rho @ A).real for A in observables]
    covariance = np.zeros((3 * n, 3 * n))
    for i, A in enumerate(observables):
        for j, B in enumerate(observables):
            covariance[i, j] = np.trace(rho @ (A @ B + B @ A)).real / 2 - means[i] * means[j]
    return covariance


def measure_in_basis(state, basis, shots):
    rho = to_density_matrix(state)
    if len(basis) != number_of_qubits(rho):
        raise ValueError("The basis must have one letter (X, Y or Z) for each qubit")
    if shots < 1:
        raise ValueError("The number of shots must be at least 1")

    U = kron_all([BASIS_ROTATION[b] for b in basis])
    probs = np.clip(np.diag(U @ rho @ compute_adjoint(U)).real, 0, None)
    return np.random.multinomial(shots, probs / probs.sum())

def measure_all_bases(state, shots):
    n = number_of_qubits(to_density_matrix(state))
    bases = ["".join(b) for b in product("XYZ", repeat = n)]
    return {basis: measure_in_basis(state, basis, shots) for basis in bases}

def reconstruct_density_matrix(counts):
    n = len(next(iter(counts)))
    rho = np.zeros((2 ** n, 2 ** n), dtype = complex)

    for pauli in product("IXYZ", repeat = n):
        signs = np.diag(kron_all([PAULI["I"] if p == "I" else PAULI["Z"] for p in pauli]))

        estimates = [signs @ c / np.sum(c) for basis, c in counts.items()
                     if all(p == "I" or p == b for p, b in zip(pauli, basis))]
        rho += np.mean(estimates) * kron_all([PAULI[p] for p in pauli])

    return mle_projection(rho / 2 ** n)

def state_tomography_1_qubit(state, shots = 1000):
    if to_density_matrix(state).shape != (2, 2):
        raise ValueError("The state must have exactly 1 qubit")
    return reconstruct_density_matrix(measure_all_bases(state, shots))

def state_tomography_2_qubits(state, shots = 1000):
    if to_density_matrix(state).shape != (4, 4):
        raise ValueError("The state must have exactly 2 qubits")
    return reconstruct_density_matrix(measure_all_bases(state, shots))

def matrix_sqrt(matrix):
    eigenvalues, eigenvectors = np.linalg.eigh(matrix)
    eigenvalues = np.clip(eigenvalues, 0, None)
    return eigenvectors @ np.diag(np.sqrt(eigenvalues)) @ compute_adjoint(eigenvectors)

def fidelity(state1, state2):
    density_matrix1 = to_density_matrix(state1)
    density_matrix2 = to_density_matrix(state2)

    root = matrix_sqrt(density_matrix1)
    return np.trace(matrix_sqrt(root @ density_matrix2 @ root)).real ** 2

def tomography_errors(state, shots_values, repeats = 30):
    exact = to_density_matrix(state)
    if exact.shape not in [(2, 2), (4, 4)]:
        raise ValueError("The state must have 1 or 2 qubits")

    errors = []
    for shots in shots_values:
        fidelities = [fidelity(exact, reconstruct_density_matrix(measure_all_bases(exact, shots)))
                      for _ in range(repeats)]
        errors.append(1 - np.mean(fidelities))
    return np.array(errors)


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
        show_statistics_table(self, max_rows)

    def _repr_html_(self):
        return statistics_table_html(self)

    def __repr__(self):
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
        show_table(self)

    def _repr_html_(self):
        return demonstration_table_html(self)

    def __repr__(self):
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
        show_table(self)

    def _repr_html_(self):
        return comparison_table_html(self)

    def __repr__(self):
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


def _format_percent(value):
    if 1e-10 < value < 0.00005:
        return "<0.01%"
    return f"{100 * value:.2f}%"

def _format_change(value):
    points = round(100 * value, 2)
    if points == 0:
        return "0.00"
    return f"▲ +{points:.2f}" if points > 0 else f"▼ −{-points:.2f}"

def _statistics_columns(statistics):
    trajectories = statistics.method == "trajectories"
    columns = [("State", "one bit per qubit, starting with qubit 0"),
               ("Ideal", "chance of this state without noise"),
               ("With noise", f"average chance over {statistics.shots:,} noisy runs" if trajectories
                else "exact chance of this state with noise")]
    if trajectories:
        columns.append(("Uncertainty", "standard error of the noisy average"))
    columns.append(("Change", "with noise minus ideal, in percentage points"))
    columns.append(("Detector reads", "how often this result was read, with readout errors" if trajectories
                    else "chance of reading this result, with readout errors"))
    return columns

def _statistics_rows(statistics, max_rows):
    if max_rows < 1:
        raise ValueError("The table needs at least one row")
    importance = np.maximum(np.maximum(statistics.ideal_probabilities, statistics.noisy_probabilities),
                            statistics.read_probabilities)
    shown = np.sort(np.argsort(-importance, kind="stable")[:max_rows])
    hidden = np.setdiff1d(np.arange(len(importance)), shown)

    groups = [(f"|{statistics.states[index]}⟩", [index]) for index in shown]
    if len(hidden) > 0:
        groups.append((f"{len(hidden)} other states", hidden))

    rows = []
    for label, indices in groups:
        ideal = statistics.ideal_probabilities[indices].sum()
        noisy = statistics.noisy_probabilities[indices].sum()
        rows.append({"label": label, "ideal": ideal, "noisy": noisy, "change": noisy - ideal,
                     "uncertainty": statistics.uncertainties[indices[0]]
                     if statistics.uncertainties is not None and len(indices) == 1 else None,
                     "read": statistics.read_probabilities[indices].sum(),
                     "count": int(statistics.read_counts[indices].sum())
                     if statistics.read_counts is not None else None})
    return rows

def _statistics_summary(statistics):
    method = "Density matrix" if statistics.method == "density_matrix" else "Repeated trajectories"
    runs = "exact calculation" if statistics.shots is None else f"{statistics.shots:,} random runs, averaged"
    return [("Method", method, runs),
            ("Fidelity", _format_percent(statistics.fidelity), "closeness to the ideal state; 100% = identical"),
            ("Purity", f"{statistics.purity:.3f}",
             f"1 = pure state; {1 / 2 ** statistics.n_qubits:.3g} = fully mixed")]

_TABLE_STYLE = """
<style>
.noisy-evolution { --surface: #ffffff; --ink: #191919; --secondary: #666666; --line: #e7e7e7; --track: #efefef;
  --ideal: #898781; --noisy: #257de0; display: inline-block; max-width: 100%; box-sizing: border-box; overflow-x: auto;
  background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: 12px; padding: 20px 24px;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 14px; line-height: 1.4; }
.vscode-dark .noisy-evolution, .vscode-high-contrast:not(.vscode-high-contrast-light) .noisy-evolution,
[data-jp-theme-light="false"] .noisy-evolution { --surface: #191919; --ink: #efefef; --secondary: #9c9c9c;
  --line: #303030; --track: #383838; --noisy: #338ced; }
.noisy-evolution .title { font-size: 18px; font-weight: 600; margin-bottom: 14px; }
.noisy-evolution .summary { display: flex; flex-wrap: wrap; gap: 12px 36px; margin-bottom: 18px; }
.noisy-evolution .summary .value { font-size: 20px; font-weight: 600; }
.noisy-evolution .note { color: var(--secondary); font-size: 12px; font-weight: 400; }
.noisy-evolution table { border-collapse: collapse; margin: 0; color: inherit; font-size: 14px; }
.noisy-evolution table tr, .noisy-evolution table tr:nth-child(even) { background: transparent; }
.noisy-evolution table tbody tr:hover { background: var(--track); }
.noisy-evolution table th, .noisy-evolution table td { border: 0; border-bottom: 1px solid var(--line);
  padding: 9px 12px; text-align: left; vertical-align: top; color: inherit; background: transparent; }
.noisy-evolution table th { font-weight: 600; }
.noisy-evolution table th .note { width: 115px; white-space: normal; }
.noisy-evolution table td { font-variant-numeric: tabular-nums; white-space: nowrap; }
.noisy-evolution table td.state { font-family: ui-monospace, monospace; font-weight: 600; }
.noisy-evolution table tfoot td { border-bottom: 0; font-weight: 600; }
.noisy-evolution .track { width: 115px; height: 6px; margin-top: 5px; border-radius: 3px; background: var(--track); }
.noisy-evolution tr:hover .track { background: var(--line); }
.noisy-evolution .bar { height: 6px; border-radius: 3px; }
</style>
"""

def statistics_table_html(statistics, max_rows = 16):
    def probability_cell(value, color, note = ""):
        note = f' <span class="note">{note}</span>' if note else ""
        return (f'<td>{_format_percent(value).replace("<", "&lt;")}{note}<div class="track">'
                f'<div class="bar" style="width:{100 * min(value, 1):.2f}%;background:var(--{color})"></div></div></td>')

    summary = "".join(f'<div><div class="note">{name}</div><div class="value">{value}</div>'
                      f'<div class="note">{note}</div></div>' for name, value, note in _statistics_summary(statistics))
    header = "".join(f'<th scope="col">{name}<div class="note">{note}</div></th>'
                     for name, note in _statistics_columns(statistics))

    trajectories = statistics.method == "trajectories"
    rows = _statistics_rows(statistics, max_rows)
    body = ""
    for row in rows:
        body += f'<tr><td class="state">{row["label"]}</td>'
        body += probability_cell(row["ideal"], "ideal") + probability_cell(row["noisy"], "noisy")
        if trajectories:
            body += "<td>–</td>" if row["uncertainty"] is None else f'<td>± {_format_percent(row["uncertainty"]).replace("<", "&lt;")}</td>'
        body += f'<td>{_format_change(row["change"])}</td>'
        body += probability_cell(row["read"], "noisy", f'{row["count"]:,} times' if trajectories else "") + "</tr>"

    total_read = _format_percent(sum(row["read"] for row in rows))
    if trajectories:
        total_read += f' <span class="note">{statistics.shots:,} times</span>'
    footer = (f'<tr><td>Total</td><td>{_format_percent(sum(row["ideal"] for row in rows))}</td>'
              f'<td>{_format_percent(sum(row["noisy"] for row in rows))}</td>'
              f'{"<td></td>" if trajectories else ""}<td></td><td>{total_read}</td></tr>')
    return (f'{_TABLE_STYLE}<div class="noisy-evolution"><div class="title">Noisy evolution: output statistics</div>'
            f'<div class="summary">{summary}</div><table><thead><tr>{header}</tr></thead>'
            f'<tbody>{body}</tbody><tfoot>{footer}</tfoot></table></div>')

def _text_table(lines):
    widths = [max(len(line[k]) for line in lines) for k in range(len(lines[0]))]
    table = ["  ".join(cell.ljust(width) for cell, width in zip(line, widths)).rstrip() for line in lines]
    table.insert(1, "  ".join("─" * width for width in widths))
    return table

def statistics_table_text(statistics, max_rows = 16):
    trajectories = statistics.method == "trajectories"
    columns = _statistics_columns(statistics)
    lines = [[name for name, _ in columns]]
    for row in _statistics_rows(statistics, max_rows):
        line = [row["label"], _format_percent(row["ideal"]), _format_percent(row["noisy"])]
        if trajectories:
            line.append("–" if row["uncertainty"] is None else f"± {_format_percent(row['uncertainty'])}")
        line.append(_format_change(row["change"]))
        line.append(_format_percent(row["read"]) + (f" ({row['count']:,} times)" if trajectories else ""))
        lines.append(line)

    table = _text_table(lines)
    summary = [f"{name}: {value} ({note})" for name, value, note in _statistics_summary(statistics)]
    legend = [f"{name}: {note}" for name, note in columns]
    return "\n".join(["Noisy evolution: output statistics", *summary, "", *table, "", *legend])

def _show_html_or_text(html, text):
    try:
        from IPython import get_ipython
        from IPython.display import HTML, display
        in_notebook = get_ipython() is not None and hasattr(get_ipython(), "kernel")
    except ImportError:
        in_notebook = False
    if in_notebook:
        display(HTML(html))
    else:
        print(text)

def show_statistics_table(statistics, max_rows = 16):
    _show_html_or_text(statistics_table_html(statistics, max_rows), statistics_table_text(statistics, max_rows))

def show_table(result):
    _show_html_or_text(result._repr_html_(), repr(result))

_VERDICT_MARKS = {"Corrected": "✓", "No damage": "○", "Not corrected": "✗"}

_DEMONSTRATION_NOTES = ["Error: I = nothing, X = bit flip, Z = phase flip, Y = both; one letter per data qubit",
                        "Worst fidelity: the lowest over all input states; 100% = always recovered",
                        "No damage: the error does not change the encoded state, so there is nothing to correct"]

def _demonstration_notes(demonstration):
    if demonstration.circuit_qubit is None:
        return _DEMONSTRATION_NOTES
    return [f"The error is placed at the end of the circuit, on qubit {demonstration.circuit_qubit}",
            _DEMONSTRATION_NOTES[0], "Fidelity: closeness to the ideal state of the circuit",
            "No damage: the error does not change this state, so there is nothing to correct"]

def _fidelity_title(demonstration):
    return "Worst fidelity" if demonstration.circuit_qubit is None else "Fidelity"

def _error_description(error):
    names = {"X": "bit flip", "Z": "phase flip", "Y": "bit and phase flip"}
    parts = []
    for pauli, name in names.items():
        qubits = [str(qubit) for qubit, letter in enumerate(error) if letter == pauli]
        if qubits:
            parts.append(f"{name} on {', '.join(qubits)}")
    return "; ".join(parts) if parts else "no error"

def _grouped_table_html(title, notes, first_column, groups, rows):
    border = "border-left:1px solid var(--line)"
    top = f'<th scope="col" rowspan="2">{first_column}</th>'
    top += "".join(f'<th scope="colgroup" colspan="{len(columns)}" style="{border}">{name}</th>' for name, columns in groups)
    second = "".join(f'<th scope="col" style="{border if k == 0 else ""}">{column}</th>'
                     for _, columns in groups for k, column in enumerate(columns))
    starts = {sum(len(columns) for _, columns in groups[:k]) for k in range(len(groups))}
    body = "".join(f'<tr><td>{row[0]}</td>'
                   + "".join(f'<td style="{border if k in starts else ""}">{cell}</td>' for k, cell in enumerate(row[1:]))
                   + "</tr>" for row in rows)
    notes = "".join(f'<div class="note">{note}</div>' for note in notes)
    return (f'{_TABLE_STYLE}<div class="noisy-evolution"><div class="title">{title}</div>'
            f'<table><thead><tr>{top}</tr><tr>{second}</tr></thead><tbody>{body}</tbody></table>'
            f'<div style="margin-top:14px">{notes}</div></div>')

def demonstration_table_html(demonstration):
    rows = []
    for row in demonstration.rows:
        cells = [f'<b>{row["error"]}</b><div class="note">{_error_description(row["error"])}</div>']
        for result in row["results"]:
            verdict = f'{_VERDICT_MARKS[result["verdict"]]} {result["verdict"]}'
            cells += [result["syndrome"], result["correction"], _format_percent(result["worst_fidelity"]),
                      f"<b>{verdict}</b>" if result["verdict"] == "Not corrected" else verdict]
        rows.append(cells)
    groups = [(name, ["Syndrome", "Correction", _fidelity_title(demonstration), "Result"]) for name in demonstration.codes]
    return _grouped_table_html("Which errors can each code correct?", _demonstration_notes(demonstration), "Error", groups, rows)

def demonstration_table_text(demonstration):
    parts = ["Which errors can each code correct?"]
    for k, name in enumerate(demonstration.codes):
        lines = [["Error", "Meaning", "Syndrome", "Correction", _fidelity_title(demonstration), "Result"]]
        for row in demonstration.rows:
            result = row["results"][k]
            lines.append([row["error"], _error_description(row["error"]), result["syndrome"], result["correction"],
                          _format_percent(result["worst_fidelity"]),
                          f'{_VERDICT_MARKS[result["verdict"]]} {result["verdict"]}'])
        parts += ["", name, *_text_table(lines)]
    return "\n".join([*parts, "", *_demonstration_notes(demonstration)])

def _comparison_notes(comparison):
    if comparison.protected_qubits is not None:
        qubits = ", ".join(str(qubit) for qubit in comparison.protected_qubits)
        return [f"Values: fidelity between the circuit with errors and the ideal circuit; protected qubits: {qubits}",
                "▲ better than unprotected, ▼ worse than unprotected",
                "Error probability: chance of an error after every gate; the gates of the code are ideal"]
    states = ("all possible input states" if comparison.n_input_states is None
              else f"{comparison.n_input_states} given input state(s)")
    return [f"Values: fidelity between input and output, averaged over {states}",
            "▲ better than unprotected, ▼ worse than unprotected",
            "Error probability: chance of an error on each data qubit; the gates of the code are ideal"]

def _comparison_cell(name, values, k):
    text = _format_percent(values[name][k])
    difference = values[name][k] - values["Unprotected"][k]
    if abs(difference) < 1e-9:
        return text
    return f"{text} {'▲' if difference > 0 else '▼'}"

def comparison_table_html(comparison):
    rows = [[f"<b>{_format_percent(probability)}</b>"]
            + [_comparison_cell(name, values, k) for values in comparison.fidelities.values() for name in values]
            for k, probability in enumerate(comparison.error_probabilities)]
    groups = [(f"{error_type} errors", list(values)) for error_type, values in comparison.fidelities.items()]
    return _grouped_table_html("Protected and unprotected qubit", _comparison_notes(comparison),
                               "Error<br>probability", groups, rows)

def comparison_table_text(comparison):
    parts = ["Protected and unprotected qubit"]
    for error_type, values in comparison.fidelities.items():
        lines = [["Error probability", *values]]
        lines += [[_format_percent(probability), *[_comparison_cell(name, values, k) for name in values]]
                  for k, probability in enumerate(comparison.error_probabilities)]
        parts += ["", f"{error_type} errors", *_text_table(lines)]
    return "\n".join([*parts, "", *_comparison_notes(comparison)])
