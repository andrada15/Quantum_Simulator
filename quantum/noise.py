import numpy as np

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
        from .state import State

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
