import { CODES, COPIES, type CorrectionSettings, type Pauli } from '../lib/correction';

const PAULIS: Pauli[] = ['I', 'X', 'Y', 'Z'];
const TITLES: Record<Pauli, string> = { I: 'no error', X: 'bit flip', Y: 'bit and phase flip', Z: 'phase flip' };

export default function CorrectionPanel({ settings, nq, onChange, placedError, onPlacedError, onDragStart, onDragEnd }: {
  settings: CorrectionSettings; nq: number; onChange: (s: CorrectionSettings) => void;
  placedError: string | null; onPlacedError: (error: string) => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void;
}) {
  const picked = settings.qubits.filter((q) => q < nq);
  const error = placedError ?? settings.error, empty = error === 'III';
  const setError = (text: string) => (placedError === null ? onChange({ ...settings, error: text }) : onPlacedError(text));
  const toggle = (q: number) => onChange({ ...settings, qubits: picked.includes(q) ? picked.filter((x) => x !== q) : [...picked, q].sort() });

  return (
    <div className="code-controls">
      <fieldset>
        <legend>Code <a className="info" href={'#docs/' + encodeURIComponent('Error correction on your circuit')} aria-label="About error correction in the docs">i</a></legend>
        <div className="chips">
          <button aria-pressed={!settings.code} onClick={() => onChange({ ...settings, code: null })}>None</button>
          {CODES.map((c) => <button key={c.id} aria-pressed={c.id === settings.code} onClick={() => onChange({ ...settings, code: c.id })}>{c.name.replace(' code', '')}</button>)}
        </div>
      </fieldset>
      {settings.code && (
        <fieldset>
          <legend>Protected qubits</legend>
          <div className="chips">
            <button aria-pressed={picked.length === 0} onClick={() => onChange({ ...settings, qubits: [] })}>All</button>
            {Array.from({ length: nq }, (_, q) => <button key={q} aria-pressed={picked.includes(q)} onClick={() => toggle(q)}>q{q}</button>)}
          </div>
          <p className="hint">Each one is kept in three qubits: a, b and c. After every gate the noise acts on all three, then the code finds and corrects the error.</p>
        </fieldset>
      )}
      <fieldset>
        <legend>{placedError === null ? 'Add an error' : 'Selected error'}</legend>
        {placedError === null && (
          <div className="error-tile">
            <button className="tile error" title="Drag it onto a qubit" draggable={!empty} disabled={empty} onDragStart={onDragStart} onDragEnd={onDragEnd}>{error}</button>
            <span className="hint">{empty ? 'Choose an error below.' : 'Drag it onto a qubit of your circuit.'}</span>
          </div>
        )}
        {[...error].map((value, i) => (
          <div key={i} className="chips" role="group" aria-label={'Error on qubit ' + COPIES[i]}>
            <span className="mono">{COPIES[i]}</span>
            {PAULIS.map((p) => <button key={p} title={TITLES[p]} aria-pressed={value === p} onClick={() => setError(error.slice(0, i) + p + error.slice(i + 1))}>{p === 'I' ? 'none' : p}</button>)}
          </div>
        ))}
        <p className="hint">X = bit flip, Z = phase flip, Y = both. A qubit without a code gets only the first error.</p>
      </fieldset>
    </div>
  );
}
