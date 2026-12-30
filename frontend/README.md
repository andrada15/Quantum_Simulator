# Quantum Simulator · web app

The web interface for the simulator in `quantum_simulator.ipynb`. It runs the simulator's own Python code in the browser (with [Pyodide](https://pyodide.org)), so the circuit builder and the code editor give the same results as the notebook. No server is needed.

## Run it

You need Node.js 22 or newer.

```bash
cd frontend
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173). The first Run takes a few seconds while Python loads in the browser.

To build the static site: `npm run build` (output in `dist/`).

## Pages

- **Circuit** – choose a ready-made circuit (Product state, Bell pair, GHZ) or draw your own by dragging gates onto the wires. Pick the architecture and the measurement, then press Run. A gate that doesn't fit is not accepted. Click a placed gate and press Delete to remove it. Click |0⟩ at the start of a wire to start that qubit in |1⟩. Import / Export uses the same JSON as `export_circuit` / `import_circuit`.
  - **Noise** (left panel): switch each kind of noise on or off, change its values, and add rules for chosen qubits and gates.
  - **Error correction** (left panel, under Noise): protects the qubits of your circuit with the 3-qubit bit-flip or phase-flip code. The noise from the Noise section acts on all three qubits after every gate and the code corrects it; you can also drag your own errors onto the wires. After Run you see the syndromes after every gate, and your circuit with and without a code, at different noise levels.
  - **Readout** shows the result, its probability and the state that follows. Drop the Readout tile on a wire to read a qubit in the middle of the circuit; on Ideal it does not change the state.
  - **Output statistics** compares the circuit with and without noise in a table, from the density matrix or from repeated runs.
  - **Plotting** opens a panel where you tick what to show: state vector, probabilities, amplitudes, Bloch sphere, density matrix, covariance matrix, purity, von Neumann entropy, the state reconstructed by tomography with its fidelity, the accuracy chart and the 3D view.
  - **Plots for** chooses the qubits; the others are traced out. Tomography works for one or two qubits.
  - **Number of shots** (1 to 1000000) is how many times each X, Y, Z basis is measured. It drives the reconstructed state and the accuracy chart.
- **Code** – write Python that uses `State`, `NoiseModel` and the gate functions, and run it (Ctrl + Enter).
  - **Debug** (F5): click line numbers to set breakpoints; the run is recorded line by line, then Step (F10), Back, Continue to the next breakpoint, with the variables at every step.
  - **Terminal**: a Python prompt that keeps the variables of your last Run or Debug.
  - **Open…** a `.py` file from your computer or **Download** it (Ctrl + S).
  - The side panel has examples and a searchable list of the functions; each one opens its page in Docs.
- **Docs** – two parts: **Guide**, with explanations of every gate, measurement, architecture, noise channel and code, and **Functions**, with one page per function in the style of the NumPy documentation: signature, parameters, returned values, errors and an example with its result. Every (i) in the app opens the matching topic.
- **3D view** – the hardware of the architecture chosen on the Circuit page (transmon, trapped ion, neutral atom, spin qubit, photonic), playing your circuit step by step up to the readout. To see another architecture, change it on the Circuit page. Space plays / pauses, ← → step, Esc (or Back in the browser) returns to the circuit, the menu top-right picks the zoom level.
- **Appearance** – in the menu at the top left: System, Light, Dark, Catppuccin Latte, Catppuccin Mocha, Panda, Nord and Atom One Light.

## Where things are

| Path | What it is |
| --- | --- |
| `src/lib/simulator.py` | The simulator: the `quantum/` package in one file (without the matplotlib plots) |
| `src/lib/python.ts` | Loads Pyodide and runs Python |
| `src/lib/circuit.ts` | Circuit model, JSON in/out, and the Python each Run executes |
| `src/lib/noise.ts`, `components/NoisePanel.tsx` | Noise values and rules, and the Python that builds the noise model |
| `src/lib/correction.ts`, `components/CorrectionPanel.tsx`, `CorrectionResults.tsx` | The error correction section of the Circuit page |
| `src/lib/analysis.ts` | The Python behind the plots: reduced states and tomography |
| `src/components/Results.tsx`, `Plots.tsx` | The plots on the Circuit page |
| `src/data/` | Gates, architectures, measurements, docs and examples |
| `src/data/reference.txt` | The function reference, in numpydoc format; the examples can be checked with `doctest` |
| `src/pages/` | Circuit, Code, Docs and 3D pages |
| `src/three/` | The 3D scenes of the architectures (three.js) |
| `src/lib/settings.ts` | Themes |
| `../backend/`, `src/lib/api.ts` | Account server (FastAPI + SQLite) and its client; not used by the app at the moment |

When `quantum/` changes, copy the changed parts into `src/lib/simulator.py` so the app stays in step.
