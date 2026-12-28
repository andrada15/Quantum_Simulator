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
  - **Plotting** opens a panel where you tick what to show: state vector, probabilities, amplitudes, Bloch sphere, density matrix, covariance matrix, purity, von Neumann entropy, the state reconstructed by tomography with its fidelity, the accuracy chart and the 3D view.
  - **Plots for** chooses the qubits; the others are traced out. Tomography works for one or two qubits.
  - **Number of shots** (1 to 1000000) is how many times each X, Y, Z basis is measured. It drives the reconstructed state and the accuracy chart.
- **Code** – write Python that uses `State`, `NoiseModel` and the gate functions, and run it (Ctrl + Enter).
  - **Debug** (F5): click line numbers to set breakpoints; the run is recorded line by line, then Step (F10), Back, Continue to the next breakpoint, with the variables at every step.
  - **Terminal**: a Python prompt that keeps the variables of your last Run or Debug.
  - **Open…** a `.py` file from your computer or **Download** it (Ctrl + S).
  - The side panel has examples and a list of the functions.
- **Docs** – explanations of every gate, measurement, architecture and noise channel. Every (i) in the app opens the matching topic.
- **3D view** – the transmon hardware, from the cryostat down to one Josephson junction, following H(q0) → CNOT(q0, q1) → readout. Each moment is explained in a box at the side, with an arrow to what it describes. Space plays / pauses, ← → step, the menu top-right picks the zoom level. Other architectures come next.
- **Appearance** – in the menu at the top left: System, Light, Dark, Catppuccin Latte, Catppuccin Mocha, Panda, Nord and Atom One Light.

## Where things are

| Path | What it is |
| --- | --- |
| `public/simulator.py` | The simulator, copied unchanged from the notebook and the `quantum/` package (without the plotting helpers and tests) |
| `src/lib/python.ts` | Loads Pyodide and runs Python |
| `src/lib/circuit.ts` | Circuit model, JSON in/out, and the Python each Run executes |
| `src/lib/analysis.ts` | The Python behind the plots: reduced states and tomography |
| `src/components/Results.tsx`, `Plots.tsx` | The plots on the Circuit page |
| `src/data/` | Gates, architectures, measurements, docs and examples |
| `src/pages/` | Circuit, Code, Docs and 3D pages |
| `src/three/` | The transmon 3D scene (three.js) |
| `src/lib/settings.ts` | Themes |
| `../backend/`, `src/lib/api.ts` | Account server (FastAPI + SQLite) and its client; not used by the app at the moment |

When the notebook or `quantum/` changes, copy the changed parts into `public/simulator.py` so the app stays in step.
