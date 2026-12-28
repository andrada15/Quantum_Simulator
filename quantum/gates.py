import numpy as np

# Matricile portilor cuantice de baza pe un qubit (X, Y, Z, H, S, T).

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
