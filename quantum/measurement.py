import numpy as np

# Masuratori pe un qubit in baza computationala si in baza Hadamard.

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



