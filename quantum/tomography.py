from itertools import product

import numpy as np

from .operations import compute_adjoint, projection, mle_projection
from .gates import H_gate, Z_gate, X_gate, Y_gate, S_gate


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
