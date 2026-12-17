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

### Accounts (optional)

Everything works without an account. To sign in and save code to an account, also start the small server in `backend/` (see `backend/README.md`):

```bash
cd backend
.venv/bin/uvicorn app:app --port 8000
```

The app reaches it through `/api` (the Vite dev server forwards it to port 8000).

## Pages

- **Circuit** – drag gates onto the wires, pick the architecture (ARCH), the measurement (MEAS) and what to show (OUT), then press Run. A gate that doesn't fit is not accepted. Click a placed gate and press Delete to remove it. Click |0⟩ at the start of a wire to start that qubit in |1⟩. Import / Export uses the same JSON as `export_circuit` / `import_circuit`.
- **Code** – write Python that uses `State`, `NoiseModel` and the gate functions, and run it (Ctrl + Enter).
  - **Debug** (F5): click line numbers to set breakpoints; the run is recorded line by line, then Step (F10), Back, Continue to the next breakpoint, with the variables at every step.
  - **Terminal**: a Python prompt that keeps the variables of your last Run or Debug.
  - **Open…** a `.py` file from your computer, **Download** it, or **Save** it to your account (Ctrl + S) and reopen it from **My files**.
  - The side panel has examples and a list of the functions.
- **Docs** – explanations of every gate, measurement, architecture and noise channel. Every (i) in the app opens the matching topic.
- **3D view** – the transmon hardware, from the cryostat down to one Josephson junction, following H(q0) → CNOT(q0, q1) → readout. Each moment is explained in a box at the side, with an arrow to what it describes. Space plays / pauses, ← → step, the menu top-right picks the zoom level. Other architectures come next.
- **Account and settings** – the person icon at the top right: sign in (optional), My files, and Settings › Appearance with System, Light, Dark, Catppuccin Latte and Catppuccin Mocha.

## Where things are

| Path | What it is |
| --- | --- |
| `public/simulator.py` | The simulator, copied unchanged from the notebook (without the plotting helpers and tests) |
| `src/lib/python.ts` | Loads Pyodide and runs Python |
| `src/lib/circuit.ts` | Circuit model, JSON in/out, and the Python each Run executes |
| `src/data/` | Gates, architectures, measurements, docs and examples |
| `src/pages/` | Circuit, Code, Docs and 3D pages |
| `src/three/` | The transmon 3D scene (three.js) |
| `src/lib/settings.ts` | Themes |
| `src/lib/api.ts`, `src/components/Account.tsx` | Sign-in, saved files, Settings |
| `../backend/` | Optional account server (FastAPI + SQLite) |

When the notebook changes, copy the changed parts into `public/simulator.py` so the app stays in step.
