import { useEffect, useRef, useState } from 'react';
import type { OutId } from '../data/model';
import { MAX_SHOTS, SHOT_STEPS, analyse, basisLabels, tomography, tomographyError, type Analysis, type Tomography } from '../lib/analysis';
import type { Matrix, Readout, Statistics } from '../lib/circuit';
import CorrectionResults, { type CorrectionRun } from './CorrectionResults';
import { AccuracyChart, Amplitudes, Bars, BlochSphere, DensityPlot, MatrixPlot, complex, fixed } from './Plots';
import ReadoutTable from './ReadoutTable';
import StatisticsTable from './StatisticsTable';

export interface RunData {
  rho: Matrix; state: { re: number[]; im: number[] }; probs: number[]; program: string; noisy: boolean; errors: boolean;
  correction: CorrectionRun | null;
  statistics: Statistics; middle: Readout[]; readout: Readout | null;
}

const validShots = (s: string) => /^\d{1,7}$/.test(s) && Number(s) >= 1 && Number(s) <= MAX_SHOTS;
const more = (n: number) => { const s = 10 ** (String(n).length - 1); return Math.min(MAX_SHOTS, (Math.floor(n / s) + 1) * s); };
const fewer = (n: number) => { if (n <= 1) return 1; const s = 10 ** (String(n - 1).length - 1); return Math.max(1, (Math.ceil(n / s) - 1) * s); };
const largest = (m: Matrix) => Math.max(1e-9, ...m.re.flat().map(Math.abs), ...m.im.flat().map(Math.abs));
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function ShotsField({ shots, onChange }: { shots: number; onChange: (n: number) => void }) {
  const [text, setText] = useState(String(shots));
  const ok = validShots(text);
  const set = (n: number) => { setText(String(n)); onChange(n); };
  const type = (v: string) => { const s = v.trim(); setText(s); if (validShots(s)) onChange(Number(s)); };
  return (
    <div className="shots">
      <label htmlFor="shots">Number of shots</label>
      <div className={'shots-box' + (ok ? '' : ' bad')}>
        <input id="shots" type="text" inputMode="numeric" autoComplete="off" value={text} aria-invalid={!ok} onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => { const f = e.key === 'ArrowUp' ? more : e.key === 'ArrowDown' ? fewer : null; if (f) { e.preventDefault(); set(f(shots)); } }} />
        <div>
          <button type="button" aria-label="More shots" onClick={() => set(more(shots))}><svg width="8" height="5" viewBox="0 0 8 5" aria-hidden="true"><path d="M4 0L8 5H0Z" fill="currentColor" /></svg></button>
          <button type="button" aria-label="Fewer shots" onClick={() => set(fewer(shots))}><svg width="8" height="5" viewBox="0 0 8 5" aria-hidden="true"><path d="M0 0H8L4 5Z" fill="currentColor" /></svg></button>
        </div>
      </div>
      {!ok && <span className="shots-error" role="alert">1 to {MAX_SHOTS}</span>}
    </div>
  );
}

function Plot({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  return <section className={'plot' + (wide ? ' wide' : '')}><h3>{title}</h3>{children}</section>;
}

export default function Results({ data, out, nq, picked, onPick, shots, onShots }: {
  data: RunData; out: Record<OutId, boolean>; nq: number; picked: number[]; onPick: (qs: number[]) => void; shots: number; onShots: (n: number) => void;
}) {
  const [analysis, setAnalysis] = useState<{ of: Matrix; qubits: number[]; data: Analysis } | null>(null);
  const [tomo, setTomo] = useState<{ of: Analysis; data: Tomography } | null>(null);
  const [errors, setErrors] = useState<{ of: Analysis; values: Record<number, number> } | null>(null);
  const cache = useRef<{ of: Analysis; values: Record<number, number> } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const inRange = picked.filter((q) => q < nq), qubits = inRange.length ? inRange : [0], key = qubits.join(',');
  const shown = analysis?.of === data.rho ? analysis : null;
  const current = shown && shown.qubits.join(',') === key ? shown.data : null;
  const small = qubits.length <= 2;

  useEffect(() => {
    let live = true;
    const qs = key.split(',').map(Number);
    setFailed(null);
    analyse(data.rho, qs).then((r) => { if (live) setAnalysis({ of: data.rho, qubits: qs, data: r }); }, (e) => { if (live) setFailed(message(e)); });
    return () => { live = false; };
  }, [data.rho, key]);

  useEffect(() => {
    if (!current || !small || !out.tomo) return;
    let live = true;
    const t = setTimeout(() => {
      tomography(current.rho, shots).then((r) => { if (live) setTomo({ of: current, data: r }); }, (e) => { if (live) setFailed(message(e)); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [current, small, shots, out.tomo]);

  useEffect(() => {
    if (!current || !small || !out.accuracy) return;
    let live = true;
    const t = setTimeout(async () => {
      if (cache.current?.of !== current) cache.current = { of: current, values: {} };
      const known = cache.current;
      try {
        for (const n of [shots, ...SHOT_STEPS.filter((s) => s < shots)]) {
          if (known.values[n] === undefined) known.values[n] = await tomographyError(current.rho, n);
          if (!live) return;
          setErrors({ of: current, values: { ...known.values } });
        }
      } catch (e) { if (live) setFailed(message(e)); }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [current, small, shots, out.accuracy]);

  const toggle = (q: number) => {
    const next = qubits.includes(q) ? qubits.filter((x) => x !== q) : [...qubits, q].sort((a, b) => a - b);
    if (next.length) onPick(next);
  };

  const all = basisLabels(nq);
  const labels = shown ? basisLabels(shown.qubits.length) : [];
  const rec = tomo && tomo.of === current ? tomo.data : null;
  const points = errors && errors.of === current
    ? [...new Set([...SHOT_STEPS.filter((s) => s < shots), shots])].filter((n) => errors.values[n] !== undefined).map((n) => ({ shots: n, error: errors.values[n] })) : [];
  const fidelityText = rec ? fixed(rec.fidelity, rec.fidelity >= 0.99995 ? 5 : 4) : '';

  return (
    <>
      {out.readout && (data.readout || data.middle.length > 0) && <ReadoutTable middle={data.middle} final={data.readout} noisy={data.noisy} />}
      {data.correction && <CorrectionResults key={'c' + data.program} program={data.program} run={data.correction} />}
      {out.stats && (data.noisy || data.errors) && <StatisticsTable key={data.program} program={data.program} exact={data.statistics} code={data.correction?.code ?? null} />}
      <div className="plots-for">
        <h2>Plots for</h2>
        {Array.from({ length: nq }, (_, q) => <button key={q} type="button" aria-pressed={qubits.includes(q)} onClick={() => toggle(q)}>q{q}</button>)}
        {(out.tomo || out.accuracy) && <ShotsField shots={shots} onChange={onShots} />}
      </div>
      {failed && <div className="alert" role="alert">{failed}</div>}
      <div className="plots">
        {shown && (out.purity || out.entropy) && (
          <div className="numbers">
            {out.purity && <div><h3>Purity</h3><span>{fixed(shown.data.purity, 3)}</span></div>}
            {out.entropy && <div><h3>Von Neumann entropy</h3><span>{fixed(shown.data.entropy, 3)}</span></div>}
          </div>
        )}
        {out.probs && <Plot title="Probabilities">{nq <= 4 ? <Bars values={data.probs} labels={all} /> : <p>Up to 4 qubits.</p>}</Plot>}
        {out.amps && <Plot title="Amplitudes">{nq <= 4 ? <Amplitudes state={data.state} labels={all} /> : <p>Up to 4 qubits.</p>}</Plot>}
        {out.state && (
          <Plot title="State vector">
            <div className="state-list">
              {data.state.re.map((re, i) => ({ i, re, im: data.state.im[i] })).filter((a) => Math.abs(a.re) + Math.abs(a.im) > 1e-3).map((a) => <div key={a.i}>{complex(a.re, a.im)} |{all[a.i]}⟩</div>)}
            </div>
          </Plot>
        )}
        {shown && out.bloch && <Plot title="Bloch sphere"><div className="spheres">{shown.data.bloch.map((b) => <BlochSphere key={b.qubit} title={'q' + b.qubit} vector={b.vector} />)}</div></Plot>}
        {shown && out.density && (
          <Plot title="Density matrix">{shown.qubits.length <= 4 ? <DensityPlot rho={shown.data.rho} labels={labels} limit={largest(shown.data.rho)} label="Density matrix" /> : <p>Up to 4 qubits.</p>}</Plot>
        )}
        {shown && out.cov && (
          <Plot title="Covariance matrix"><MatrixPlot values={shown.data.covariance} labels={shown.qubits.flatMap((q) => ['X', 'Y', 'Z'].map((p) => p + q))} limit={1} label="Covariance matrix" /></Plot>
        )}
        {current && rec && out.tomo && small && (
          <Plot title={'Reconstructed state, fidelity ' + fidelityText}><DensityPlot rho={rec.rho} labels={labels} limit={largest(current.rho)} label="Reconstructed state" /></Plot>
        )}
        {out.accuracy && small && <Plot title="Accuracy" wide><AccuracyChart points={points} shots={shots} /></Plot>}
        {(out.tomo || out.accuracy) && !small && <p className="note">Tomography works for one or two qubits.</p>}
      </div>
    </>
  );
}
