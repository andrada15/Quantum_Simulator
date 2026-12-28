from itertools import cycle

import numpy as np
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap

from .tomography import (to_density_matrix, number_of_qubits, reduced_density_matrix,
                         bloch_vector, pauli_covariance_matrix, tomography_errors)

# Functii de vizualizare: probabilitati, amplitudini, sfera Bloch si actiunea unei porti.

#REPREZENTAREA PROBABILITATILOR
def plot_state_probabilities(state):
    state = np.array(state, dtype=complex)
    probs = np.abs(state) ** 2
    n = int(np.log2(len(state)))
    plt.figure(figsize=(max(4, len(state) * 0.6), 3.5))
    plt.bar(np.arange(len(probs)), probs)
    plt.xticks(np.arange(len(probs)), [format(k, f"0{n}b") for k in range(len(probs))])
    plt.ylim(0, 1)
    plt.xlabel("Basis state")
    plt.ylabel("Probability")
    plt.title("Measurement probabilities")
    plt.tight_layout()
    plt.show()

#REPREZENTAREA SFEREI BLOCH
def _draw_bloch(ax, state, name = ""):
    x, y, z = bloch_vector(state)
    r = np.sqrt(x ** 2 + y ** 2 + z ** 2)

    u, v = np.mgrid[0:2 * np.pi:30j, 0:np.pi:15j]
    ax.plot_wireframe(np.cos(u) * np.sin(v), np.sin(u) * np.sin(v), np.cos(v),
                      color="lightgray", linewidth=0.5)

    for d in [(1, 0, 0), (0, 1, 0), (0, 0, 1)]:
        ax.plot([-d[0], d[0]], [-d[1], d[1]], [-d[2], d[2]], color="gray", linewidth=0.8)
    ax.text(0, 0, 1.15, "|0>");  ax.text(0, 0, -1.25, "|1>")
    ax.text(1.2, 0, 0, "|+>");   ax.text(-1.35, 0, 0, "|->")
    ax.text(0, 1.2, 0, "|+i>");  ax.text(0, -1.4, 0, "|-i>")

    if r > 1e-9:
        ax.quiver(0, 0, 0, x, y, z, color="red", linewidth=2, arrow_length_ratio=0.1)
        theta = np.arccos(np.clip(z / r, -1, 1))
        phi = np.arctan2(y, x) if np.hypot(x, y) > 1e-9 else 0.0
        info = f"θ = {theta:.2f}, φ = {phi:.2f}, |r| = {r:.2f}"
    else:
        ax.scatter([0], [0], [0], color="red", s=40)
        info = "|r| = 0.00 (maximally mixed)"

    ax.set_box_aspect((1, 1, 1))
    ax.set_axis_off()
    ax.set_title(f"{name}\n{info}" if name else info, fontsize=10)

def plot_bloch_representation(state):
    fig = plt.figure(figsize=(5, 5))
    _draw_bloch(fig.add_subplot(projection="3d"), state)
    plt.show()

def plot_reduced_bloch(state, qubits = None):
    if qubits is None:
        qubits = range(number_of_qubits(to_density_matrix(state)))
    qubits = np.atleast_1d(qubits)

    fig = plt.figure(figsize=(4 * len(qubits), 4.5))
    for k, q in enumerate(qubits):
        ax = fig.add_subplot(1, len(qubits), k + 1, projection="3d")
        _draw_bloch(ax, reduced_density_matrix(state, [q]), name=f"Qubit {q}")
    plt.show()

_DIVERGING = LinearSegmentedColormap.from_list("blue_gray_red", ["#257de0", "#efefef", "#dc3c3d"])

def _draw_matrix(ax, matrix, labels, limit, title):
    image = ax.imshow(matrix, cmap=_DIVERGING, vmin=-limit, vmax=limit)
    ax.set_xticks(range(len(labels)), labels, rotation=90 if len(labels) > 4 else 0)
    ax.set_yticks(range(len(labels)), labels)
    ax.set_title(title)
    if len(labels) <= 8:
        for i in range(len(labels)):
            for j in range(len(labels)):
                value = round(float(matrix[i, j]), 2) + 0.0
                ax.text(j, i, f"{value:.2f}", ha="center", va="center", fontsize=8)
    return image

def plot_density_matrix(state, qubits = None, title = "Density matrix"):
    rho = to_density_matrix(state) if qubits is None else reduced_density_matrix(state, qubits)
    n = number_of_qubits(rho)
    labels = [f"|{k:0{n}b}>" for k in range(2 ** n)]
    limit = max(np.abs(rho.real).max(), np.abs(rho.imag).max())

    size = min(9, max(3.5, 0.6 * 2 ** n))
    fig, axes = plt.subplots(1, 2, figsize=(2 * size + 1, size + 0.6), layout="constrained")
    _draw_matrix(axes[0], rho.real, labels, limit, "Real part")
    image = _draw_matrix(axes[1], rho.imag, labels, limit, "Imaginary part")
    fig.colorbar(image, ax=axes, shrink=0.8)
    if qubits is not None:
        title += f" - qubits {[int(q) for q in np.atleast_1d(qubits)]}"
    fig.suptitle(title)
    plt.show()

def plot_covariance_matrix(state, qubits = None, title = "Pauli covariance matrix"):
    rho = to_density_matrix(state)
    if qubits is None:
        qubits = range(number_of_qubits(rho))
    qubits = [int(q) for q in np.atleast_1d(qubits)]
    covariance = pauli_covariance_matrix(reduced_density_matrix(rho, qubits))
    labels = [f"{p}{q}" for q in qubits for p in "XYZ"]

    size = min(9, max(4, 0.65 * len(labels)))
    fig, ax = plt.subplots(figsize=(size + 1, size), layout="constrained")
    image = _draw_matrix(ax, covariance, labels, 1, title)
    for k in range(1, len(qubits)):
        ax.axhline(3 * k - 0.5, color="black", linewidth=1)
        ax.axvline(3 * k - 0.5, color="black", linewidth=1)
    fig.colorbar(image, ax=ax, shrink=0.8)
    plt.show()

def plot_gate_representation(gate):
    gate = np.array(gate, dtype=complex)
    if gate.shape != (2, 2) or not np.allclose(gate.imag, 0) or not np.allclose(np.linalg.eigvals(gate).imag, 0):
        raise ValueError("Only 2x2 real gates with real eigenvalues can be drawn in the plane (e.g. X, Z, H)")
    gate = gate.real
    rng = np.random.default_rng(0)
    vectors = rng.uniform(-1, 1, size=(12, 2))      # 12 vectori aleatori în plan

    plt.figure(figsize=(5, 5))
    for v in vectors:
        w = gate @ v
        plt.arrow(0, 0, v[0], v[1], color="lightgray", width=0.005, length_includes_head=True)
        plt.arrow(0, 0, w[0], w[1], color="tab:blue", alpha=0.5, width=0.005, length_includes_head=True)
        plt.plot([v[0], w[0]], [v[1], w[1]], ":", color="gray", linewidth=0.7)   # unde a „sărit” vârful

    eigenvalues, eigenvectors = np.linalg.eig(gate)
    for k in range(len(eigenvalues)):
        v = np.real(eigenvectors[:, k])
        w = gate @ v
        plt.arrow(0, 0, v[0], v[1], color="black", width=0.015, length_includes_head=True)
        plt.arrow(0, 0, w[0], w[1], color="red", width=0.008, length_includes_head=True,
                  label=f"λ = {np.real(eigenvalues[k]):.2f}")

    plt.axhline(0, color="gray", linewidth=0.5)
    plt.axvline(0, color="gray", linewidth=0.5)
    plt.gca().set_aspect("equal")
    plt.xlim(-1.6, 1.6); plt.ylim(-1.6, 1.6)
    plt.legend(loc="upper left", fontsize=8)
    plt.title("gri: v   albastru: gate·v\nnegru: vector propriu   roșu: gate·vector propriu", fontsize=9)
    plt.tight_layout()
    plt.show()

def plot_state_amplitudes(state):
    state = np.array(state, dtype=complex)
    x = np.arange(len(state))
    width = 0.4
    plt.figure(figsize=(max(4, len(state) * 0.6), 3.5))
    plt.bar(x - width / 2, state.real, width, label="Real")
    plt.bar(x + width / 2, state.imag, width, label="Imaginary")
    plt.axhline(0, color="black", linewidth=0.8)
    plt.ylim(-1, 1)
    plt.xlabel("Basis state")
    plt.ylabel("Amplitude")
    plt.title("State amplitudes")
    plt.legend()
    plt.tight_layout()
    plt.show()

def plot_tomography_accuracy(states, shots_values, repeats = 30):
    plt.figure(figsize=(7, 4.5))
    for (name, state), marker in zip(states.items(), cycle("osD^vP")):
        errors = tomography_errors(state, shots_values, repeats)
        plt.loglog(shots_values, errors, marker=marker, linewidth=2, label=name)

    plt.xlabel("Shots per basis")
    plt.ylabel("Mean infidelity (1 - F)")
    plt.title(f"Tomography error vs number of measurements ({repeats} repeats)")
    plt.grid(True, color="lightgray", linewidth=0.5)
    plt.legend()
    plt.tight_layout()
    plt.show()
