import { useEffect, useState } from 'react';
import { STATISTICS_JSON, type Statistics } from '../lib/circuit';
import { evalPython } from '../lib/python';

const MAX_ROWS = 16;
const RUNS = [100, 400, 1000, 3000];
const percent = (v: number) => (v > 1e-10 && v < 0.00005 ? '<0.01%' : (100 * v).toFixed(2) + '%');
const change = (v: number) => { const p = Math.round(v * 1e4) / 100; return p === 0 ? '0.00' : p > 0 ? `▲ +${p.toFixed(2)}` : `▼ −${(-p).toFixed(2)}`; };
const sum = (values: number[], rows: number[]) => rows.reduce((t, i) => t + values[i], 0);

export default function StatisticsTable({ program, exact, code }: { program: string; exact: Statistics; code: string | null }) {
  const [method, setMethod] = useState<'exact' | 'runs'>('exact');
  const [runs, setRuns] = useState(400);
  const [sampled, setSampled] = useState<Statistics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (method !== 'runs') return;
    let live = true;
    setSampled(null); setError(null);
    evalPython<Statistics>(`${program}${STATISTICS_JSON}json.dumps(_statistics_json(simulate_noisy_evolution(s, "trajectories", ${runs})))`)
      .then((r) => { if (live) setSampled(r); }, (e) => { if (live) setError(String(e?.message ?? e)); });
    return () => { live = false; };
  }, [program, method, runs]);

  const data = method === 'exact' ? exact : sampled;
  return (
    <section className="stat-card" aria-label="Output statistics">
      <div className="stat-head">
        <h2>Output statistics</h2>
        <div className="seg" role="tablist" aria-label="Method">
          <button role="tab" aria-selected={method === 'exact'} onClick={() => setMethod('exact')}>Density matrix</button>
          <button role="tab" aria-selected={method === 'runs'} onClick={() => setMethod('runs')}>Repeated runs</button>
        </div>
        {method === 'runs' && <label className="runs">Runs<select className="sel" value={runs} onChange={(e) => setRuns(Number(e.target.value))}>{RUNS.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {!data && !error && <div className="loading">Running the circuit {runs} times…</div>}
      {data && <Table data={data} code={code} />}
    </section>
  );
}

function Table({ data, code }: { data: Statistics; code: string | null }) {
  const n = Math.log2(data.ideal.length), runs = data.shots;
  const weight = data.ideal.map((v, i) => Math.max(v, data.noisy[i], data.read[i]));
  const order = weight.map((_, i) => i).sort((a, b) => weight[b] - weight[a]);
  const shown = order.slice(0, MAX_ROWS).sort((a, b) => a - b), hidden = order.slice(MAX_ROWS);
  const groups = [...shown.map((i) => ({ name: `|${i.toString(2).padStart(n, '0')}⟩`, rows: [i] })), ...(hidden.length ? [{ name: `${hidden.length} other states`, rows: hidden }] : [])];
  const bar = (v: number, kind: string) => <div className="stat-track"><i className={kind} style={{ width: 100 * Math.min(1, v) + '%' }} /></div>;
  return (
    <>
      <div className="stat-summary">
        <div><small>Method</small><b>{runs ? 'Repeated runs' : 'Density matrix'}</b><small>{runs ? `average of ${runs} random runs` : 'exact calculation'}</small></div>
        <div><small>Fidelity</small><b>{percent(data.fidelity)}</b><small>closeness to the ideal state</small></div>
        <div><small>Purity</small><b>{data.purity.toFixed(3)}</b><small>1 = pure, {Number((1 / 2 ** n).toFixed(3))} = fully mixed</small></div>
      </div>
      <div className="stat-scroll">
        <table className="stat">
          <thead>
            <tr>
              <th scope="col">State<small>one bit per qubit, q0 first</small></th>
              <th scope="col">Ideal<small>chance without noise</small></th>
              <th scope="col">{code ? 'With noise and code' : 'With noise'}<small>{runs ? 'average chance over the runs' : code ? 'exact chance after correction' : 'exact chance with noise'}</small></th>
              {runs && <th scope="col">Uncertainty<small>standard error of the average</small></th>}
              <th scope="col">Change<small>noise minus ideal, in points</small></th>
              <th scope="col">Detector reads<small>{runs ? 'how often it was read, with readout errors' : 'chance to be read, with readout errors'}</small></th>
            </tr>
          </thead>
          <tbody>
            {groups.map(({ name, rows }) => {
              const ideal = sum(data.ideal, rows), noisy = sum(data.noisy, rows), read = sum(data.read, rows);
              return (
                <tr key={name}>
                  <td className="mono"><b>{name}</b></td>
                  <td>{percent(ideal)}{bar(ideal, 'ideal')}</td>
                  <td>{percent(noisy)}{bar(noisy, 'noisy')}</td>
                  {runs && <td>{rows.length === 1 ? '± ' + percent(data.uncertainties![rows[0]]) : '–'}</td>}
                  <td>{change(noisy - ideal)}</td>
                  <td>{percent(read)}{runs && <small className="inline">{sum(data.counts!, rows)} times</small>}{bar(read, 'noisy')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
