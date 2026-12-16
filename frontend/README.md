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

- **Circuit** – drag gates onto the wires, pick the architecture (ARCH), the measurement (MEAS) and what to show (OUT), then press Run. A gate that doesn't fit is not accepted. Click a placed gate and press Delete to remove it. Click |0⟩ at the start of a wire to start that qubit in |1⟩. Import / Export uses the same JSON as `export_circuit` / `import_circuit`.
- **Code** – write Python that uses `State`, `NoiseModel` and the gate functions, and run it. The side panel has examples and a list of the functions.
- **Docs** – explanations of every gate, measurement, architecture and noise channel. Every (i) in the app opens the matching topic.
- **3D view** – the transmon hardware, from the cryostat down to one Josephson junction, following H(q0) → CNOT(q0, q1) → readout. Space plays / pauses, ← → step, the menu top-right picks the zoom level. Other architectures come next.

## Where things are

| Path | What it is |
| --- | --- |
| `public/simulator.py` | The simulator, copied unchanged from the notebook (without the plotting helpers and tests) |
| `src/lib/python.ts` | Loads Pyodide and runs Python |
| `src/lib/circuit.ts` | Circuit model, JSON in/out, and the Python each Run executes |
| `src/data/` | Gates, architectures, measurements, docs and examples |
| `src/pages/` | Circuit, Code, Docs and 3D pages |
| `src/three/` | The transmon 3D scene (three.js) |

When the notebook changes, copy the changed parts into `public/simulator.py` so the app stays in step.
