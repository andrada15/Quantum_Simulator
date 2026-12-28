import numpy as np

from .gates import H_gate

# Operatii pe stari si porti de un qubit: validare, algebra matriceala, schimbari de baza, coordonate polare.

def is_valid_state(state):
    sum = 0
    for i in state:
        sum += np.abs(i) ** 2
    print(sum)
    if np.allclose(sum, 1):
        return True
    return False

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
