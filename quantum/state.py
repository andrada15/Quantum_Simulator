import json

import numpy as np

from .noise import IDENTITY, PAULI_X, PAULI_Y, PAULI_Z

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




    
