# Quantum simulator — taken unchanged from quantum_simulator.ipynb (cells: imports, gates, functions,
# single-qubit measurements, State, noise channels, NoiseModel, to_polar) and from quantum/ (projections, tomography).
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

    def making_unitary_matrix(self, gate, n_gate, starting_qubit, total_qubits = None):
        if total_qubits is None:
            total_qubits = self.n_qubits
        before = np.eye(2 ** starting_qubit)
        after = np.eye(2 ** (total_qubits - starting_qubit - n_gate))
        U = np.kron(np.kron(before, gate), after)
        return U
    
    def apply_gate_no_noise(self, gate, n_gate, starting_qubit):
        # TODO task 2.3
        U = self.making_unitary_matrix(gate, n_gate, starting_qubit)
        self.state = U @ self.state

    def apply_gate_with_noise(self, gate, n_gate, starting_qubit):
        U = self.making_unitary_matrix(gate, n_gate, starting_qubit)
        self.state = U @ self.state                            
        self.apply_noise(list(range(starting_qubit, starting_qubit + n_gate)))
        
    def apply_gate(self, gate, n_gate, starting_qubit, name = None):
        if self.noise is None:
            self.apply_gate_no_noise(gate, n_gate, starting_qubit)
        else:
            self.apply_gate_with_noise(gate, n_gate, starting_qubit)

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
        self.state = U @ self.state
        self.apply_noise([control_qubit] + list(range(target_qubit, target_qubit + n_gate)))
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



    #support for circuit export and import
    # format JSON:
    # {"n_qubits": 2, "initial_state": [0, 0],
    #  "gates": [{"gate": "H", "target": 0},
    #            {"gate": "CNOT", "target": 0},
    #            {"gate": "CUSTOM", "target": 0, "n_qubits": 1, "matrix": {"re": [[...]], "im": [[...]]}},
    #            {"gate": "CU", "control": 0, "target": 1, "n_qubits": 1, "matrix": {...}}]}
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
            run.initialize_state(self.initial_values)
            run.run_ops(self.circuit)
            rho += np.outer(run.state, run.state.conj())
        return rho / shots

    def purity(self, rho):
        # Tr(rho^2) = 1 pentru stare pura, < 1 pentru stare mixta
        return np.trace(rho @ rho).real


    #add ability to simulate quantum noise: random bit-flip (X-gate) and random phase
    #flip (Z-gate) for each qubit after each gate applied with probability p (configurable)
    def apply_noise(self, touched):                            # touched = qubitii atinsi de poarta
        nm = self.noise
        if nm is None:
            return                                             # fara zgomot
        multi = len(touched) >= 2
        t = nm.t_2q if multi else nm.t_1q                      # cat dureaza poarta (pentru T1/T2)
        p_gate = nm.p_depol_2q if multi else nm.p_depol_1q     # eroarea de poarta potrivita
        for q in range(self.n_qubits):                         # TOTI qubitii (cerinta: "for each qubit")
            touch = q in touched
            chans = []
            if touch and nm.over_rotation:                     # eroare coerenta: rotatie Z fixa
                a = nm.over_rotation
                self._kraus_on_qubit([np.diag([np.exp(-1j * a / 2), np.exp(1j * a / 2)])], q)
            if touch and p_gate > 0:
                chans.append(depolarizing(p_gate))             # eroare de poarta doar pe qubitii atinsi
            if touch and nm.p_loss > 0:
                chans.append(amplitude_damping(nm.p_loss))     # pierdere (fotoni, atomi)
            if nm.p_x > 0:
                chans.append(bit_flip(nm.p_x))                 # X cu prob. p (cerinta)
            if nm.p_z > 0:
                chans.append(phase_flip(nm.p_z))               # Z cu prob. p, independent (cerinta)
            chans += idle_channels(t, nm.T1, nm.T2)            # decoerenta pe durata portii, pe toti qubitii
            for ops in chans:
                self._kraus_on_qubit(ops, q)                   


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


I2 = np.eye(2, dtype=complex)                       
X = np.array([[0, 1], [1, 0]], dtype=complex)       
Y = np.array([[0, -1j], [1j, 0]], dtype=complex)    
Z = np.array([[1, 0], [0, -1]], dtype=complex)      

def bit_flip(p):
    return [np.sqrt(1 - p) * I2, np.sqrt(p) * X]    

def phase_flip(p):
    return [np.sqrt(1 - p) * I2, np.sqrt(p) * Z]    

def depolarizing(p):
    return [np.sqrt(1 - p) * I2] + [np.sqrt(p / 3) * P for P in (X, Y, Z)]   

def amplitude_damping(g):                            
    return [np.array([[1, 0], [0, np.sqrt(1 - g)]], dtype=complex),   
            np.array([[0, np.sqrt(g)], [0, 0]], dtype=complex)]       

def phase_damping(l):                                
    return [np.array([[1, 0], [0, np.sqrt(1 - l)]], dtype=complex),
            np.array([[0, 0], [0, np.sqrt(l)]], dtype=complex)]

def idle_channels(t, T1, T2):                        
    chans = []
    if np.isfinite(T1):
        chans.append(amplitude_damping(1 - np.exp(-t / T1)))      
    inv_tphi = 1 / T2 - (1 / (2 * T1) if np.isfinite(T1) else 0)  
    if inv_tphi > 1e-12:
        chans.append(phase_damping(1 - np.exp(-2 * t * inv_tphi)))  
    return chans


class NoiseModel:
    def __init__(self, name="custom", p_x=0.0, p_z=0.0, p_depol_1q=0.0, p_depol_2q=0.0,
                 p_loss=0.0, T1=np.inf, T2=np.inf, t_1q=0.0, t_2q=0.0,
                 readout_error=0.0, over_rotation=0.0):
        self.name = name
        self.p_x, self.p_z = p_x, p_z                      
        self.p_depol_1q = p_depol_1q                       
        self.p_depol_2q = p_depol_2q                       
        self.p_loss = p_loss                               
        self.T1, self.T2 = T1, T2                          
        self.t_1q, self.t_2q = t_1q, t_2q                  
        self.readout_error = readout_error                 
        self.over_rotation = over_rotation                 
        assert T2 <= 2 * T1, "T2 > 2*T1 nu e fizic"

    @classmethod
    def task(cls, p):                                      
        return cls("task", p_x=p, p_z=p)

    @classmethod
    def transmon(cls):                                     
        return cls("transmon", p_depol_1q=1e-3, p_depol_2q=1e-2, T1=100e-6, T2=80e-6,
                   t_1q=30e-9, t_2q=250e-9, readout_error=0.02)

    @classmethod
    def trapped_ion(cls):                                  
        return cls("ion", p_depol_1q=1e-4, p_depol_2q=3e-3, T1=np.inf, T2=1.0,
                   t_1q=10e-6, t_2q=200e-6, readout_error=1e-3)

    @classmethod
    def photonic(cls):                                     
        return cls("photonic", p_loss=0.02, p_depol_2q=0.05, readout_error=0.05)

    @classmethod
    def neutral_atom(cls):                                 
        return cls("neutral_atom", p_depol_1q=5e-4, p_depol_2q=5e-3, p_loss=1e-3,
                   T1=10.0, T2=1e-2, t_1q=1e-6, t_2q=250e-9, readout_error=0.005)

    @classmethod
    def spin_qubit(cls):                                   
        return cls("spin", p_depol_1q=1e-3, p_depol_2q=1e-2, T1=1e-3, T2=2e-5,
                   t_1q=100e-9, t_2q=200e-9, readout_error=0.01)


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
