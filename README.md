# Quantum Simulator

Simulator de circuite cuantice scris în Python cu NumPy, într-un singur notebook: `quantum_simulator.ipynb`.

## Ce conține

**Un qubit**
- Porțile X, Y, Z, H, S, T ca matrici.
- Operații pe matrici: determinant, transpusă, adjunctă, rang, valori și vectori proprii, verificarea unitarității.
- Schimbare de bază între baza computațională și baza Hadamard (|+⟩, |−⟩).
- Măsurători în baza computațională și în baza Hadamard.
- Coordonate polare ale stării (θ, φ).

**Mai mulți qubiți: clasa `State`**
- Inițializare cu N qubiți, în |0…0⟩ sau într-o stare de bază aleasă.
- Porți: H, X, S, CNOT, CNOT10, CH, SWAP, TOFFOLI, CY, CZ, CT, CS.
- Porți definite de utilizator, date ca matrice (`apply_custom_gate`) sau ca serie de alte porți (`apply_gates_series`).
- Controlled-U pentru orice poartă U, cu control și target pe orice qubiți, nu neapărat vecini.
- Export și import de porți (matrice în fișier text).
- Export și import de circuite în JSON (`export_circuit`, `import_circuit`). Formatul păstrează și porțile custom, și controlled-U.
- Matricea de densitate (`compute_density_matrix`):
  - pentru o stare pură, ρ = |ψ⟩⟨ψ|;
  - pentru o stare mixtă (cu zgomot), media peste N rulări: `compute_density_matrix(shots=N)`;
  - puritatea Tr(ρ²) se calculează cu `purity`.
- Măsurători:
  - eșantionare și măsurare proiectivă pe toți qubiții;
  - măsurare pe un singur qubit și măsurare în baza ±;
  - POVM (trine);
  - măsurare slabă și măsurare continuă;
  - măsurare destructivă și măsurare indirectă (cu ancilla);
  - măsurare de paritate și măsurare Bell.

**Zgomot: clasa `NoiseModel`**
- Canale: bit-flip, phase-flip, depolarizare, amortizare de amplitudine, amortizare de fază, decoerență T1/T2.
- Modele predefinite: `task(p)` (bit-flip și phase-flip cu probabilitatea p), `transmon`, `trapped_ion`, `photonic`, `neutral_atom`, `spin_qubit`.
- Zgomotul e aleator: după fiecare poartă se alege la întâmplare un operator Kraus (simulare cu traiectorii).

**Vizualizare**
- Probabilitățile de măsurare și amplitudinile stării.
- Sfera Bloch.
- Acțiunea unei porți asupra vectorilor din plan.

## Exemplu

```python
s = State(2, noise=NoiseModel.task(0.05))
s.apply_H_gate(0)
s.apply_CNOT_gate(0)

s.export_circuit("bell.json")             # salvează circuitul
rho = s.compute_density_matrix(shots=5000)
print(s.purity(rho))                      # < 1, deoarece zgomotul face starea mixtă

r = State(2)
r.import_circuit("bell.json")             # reface același circuit
```

## Rulare

Ai nevoie de Python 3, `numpy` și `matplotlib`. Deschide notebook-ul și rulează celulele în ordine.
