import { useEffect, useState } from 'react';
import CodeCircuit from './CodeCircuit';
import ProtectionChart, { SERIES } from './ProtectionChart';
import { CODES, COPIES, CORRECTED, NOISE_LEVELS, compareOnCircuit, errorsOnCircuit, type CodeId, type Comparison, type ErrorRow, type Syndrome } from '../lib/correction';

const MARKS = { Corrected: '✓', 'No damage': '○', 'Not corrected': '✗' };
const KINDS = ['Bit flip', 'Phase flip', 'Depolarizing'];
const percent = (v: number) => (100 * v).toFixed(2) + '%';
const names = (qubits: number[]) => qubits.map((q) => 'q' + q).join(', ');
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface CorrectionRun { code: CodeId; qubits: number[]; steps: string[]; syndromes: Syndrome[]; fidelities: Record<string, number> }

export default function CorrectionResults({ program, run }: { program: string; run: CorrectionRun }) {
  const def = CODES.find((c) => c.id === run.code)!;
  const [picked, setPicked] = useState(() => Math.max(0, run.syndromes.findIndex((s) => s.gate === 'ERROR')));
  const [kind, setKind] = useState('Bit flip');
  const [comparisons, setComparisons] = useState<Record<string, Comparison>>({});
  const [qubit, setQubit] = useState(run.qubits[0]);
  const [errors, setErrors] = useState<Record<number, ErrorRow[]>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const comparison = comparisons[kind], rows = errors[qubit];

  useEffect(() => {
    if (comparison) return;
    let live = true;
    compareOnCircuit(program, kind).then((r) => { if (live) setComparisons((c) => ({ ...c, [kind]: r })); }, (e) => { if (live) setFailed(message(e)); });
    return () => { live = false; };
  }, [program, kind, comparison]);

  useEffect(() => {
    if (rows) return;
    let live = true;
    errorsOnCircuit(program, qubit).then((r) => { if (live) setErrors((x) => ({ ...x, [qubit]: r })); }, (e) => { if (live) setFailed(message(e)); });
    return () => { live = false; };
  }, [program, qubit, rows]);

  const step = run.syndromes[picked];
  const certain = step && Object.keys(step.probabilities).find((s) => step.probabilities[s] > 1 - 1e-9);
  const [first, second] = Object.values(run.fidelities).sort((a, b) => b - a);

  return (
    <section className="stat-card" aria-label="Error correction">
      <h2>Error correction</h2>
      <div className="stat-summary">
        <div><small>Code</small><b>{def.name}</b><small>on {names(run.qubits)}</small></div>
        {SERIES.map((s) => (
          <div key={s.name}><small>{s.name === 'Unprotected' ? 'Without a code' : 'With the ' + s.name.toLowerCase()}</small><b>{percent(run.fidelities[s.name])}</b><small>fidelity{run.fidelities[s.name] === first && first - second > 1e-6 ? ', the best' : ''}</small></div>
        ))}
      </div>
      {failed && <div className="alert" role="alert">{failed}</div>}

      <h3>What the code finds in your circuit</h3>
      {!step && <p className="hint">Nothing to correct: no noise or error reaches the protected qubits. Drag an error onto one of them, or choose an architecture with noise.</p>}
      {step && (
        <>
          <div className="stat-scroll steps">
            <table className="stat">
              <thead>
                <tr>
                  <th scope="col">After<small>choose a row to see its circuit</small></th>
                  <th scope="col">Qubit<small>protected</small></th>
                  {Object.entries(CORRECTED).sort(([, a], [, b]) => (a ?? -1) - (b ?? -1)).map(([s, q]) => <th key={s} scope="col"><span className="mono">{s}</span><small>{q === null ? 'no correction' : `${def.gate} on ${COPIES[q]}`}</small></th>)}
                </tr>
              </thead>
              <tbody>
                {run.syndromes.map((s, i) => (
                  <tr key={i} className={i === picked ? 'on' : ''} onClick={() => setPicked(i)}>
                    <td><button className="row-button" aria-pressed={i === picked}>{run.steps[s.step]}</button></td>
                    <td className="mono">q{s.qubit}</td>
                    {Object.entries(CORRECTED).sort(([, a], [, b]) => (a ?? -1) - (b ?? -1)).map(([key]) => <td key={key}>{percent(s.probabilities[key])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">The chance of each syndrome, and the correction it leads to.</p>
          <CodeCircuit qubit={step.qubit} phase={run.code === 'phase'} error={step.gate === 'ERROR' ? run.steps[step.step].slice(6, 9) : null} syndrome={certain ?? null} corrected={certain ? CORRECTED[certain] : null} gate={def.gate} />
        </>
      )}

      <div className="stat-head">
        <h3>Your circuit at different noise levels</h3>
        <div className="seg" role="tablist" aria-label="Type of error">{KINDS.map((k) => <button key={k} role="tab" aria-selected={k === kind} onClick={() => setKind(k)}>{k}</button>)}</div>
      </div>
      {!comparison && !failed && <div className="loading">Running your circuit at each level…</div>}
      {comparison && (
        <div className="compare">
          <ProtectionChart levels={NOISE_LEVELS} lines={comparison} />
          <div className="stat-scroll">
            <table className="stat">
              <thead><tr><th scope="col">Error probability<small>after every gate</small></th>{SERIES.map((s) => <th key={s.name} scope="col">{s.name}<small>fidelity</small></th>)}</tr></thead>
              <tbody>
                {NOISE_LEVELS.map((p, i) => (
                  <tr key={p}>
                    <td><b>{Math.round(100 * p)}%</b></td>
                    {SERIES.map((s) => { const v = comparison[s.name][i], d = v - comparison.Unprotected[i]; return <td key={s.name}>{percent(v)}{Math.abs(d) > 1e-9 ? (d > 0 ? ' ▲' : ' ▼') : ''}</td>; })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="hint">▲ better than without a code, ▼ worse. Here only the chosen type of error is used, instead of the values in Noise and the errors you placed.</p>

      <div className="stat-head">
        <h3>What each code corrects at the end of your circuit</h3>
        <label className="runs">Error on<select className="sel" value={qubit} onChange={(e) => setQubit(Number(e.target.value))}>{run.qubits.map((q) => <option key={q} value={q}>q{q}</option>)}</select></label>
      </div>
      {!rows && !failed && <div className="loading">Trying every error…</div>}
      {rows && (
        <div className="stat-scroll">
          <table className="stat">
            <thead>
              <tr><th rowSpan={2} scope="col">Error<small>on a, b, c</small></th>{CODES.map((c) => <th key={c.id} colSpan={4} scope="colgroup" className="split">{c.name}</th>)}</tr>
              <tr>{CODES.map((c) => ['Syndrome', 'Correction', 'Fidelity', 'Result'].map((h, i) => <th key={c.id + h} scope="col" className={i ? '' : 'split'}>{h}</th>))}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.error}>
                  <td><b className="mono">{r.error}</b></td>
                  {r.results.map((x, i) => [
                    <td key={i + 's'} className="mono split">{x.syndrome}</td>,
                    <td key={i + 'c'}>{x.correction.replace(/qubit (\d)/, (_, q) => COPIES[q])}</td>,
                    <td key={i + 'f'}>{percent(x.worst_fidelity)}</td>,
                    <td key={i + 'v'} className={x.verdict === 'Not corrected' ? 'wrong' : ''}>{MARKS[x.verdict]} {x.verdict}</td>,
                  ])}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="hint">Each error is tried alone, without noise. “No damage” means it does not change the state of your circuit.</p>
    </section>
  );
}
