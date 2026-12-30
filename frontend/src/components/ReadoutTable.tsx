import type { Readout } from '../lib/circuit';
import { complex } from './Plots';

const percent = (v: number) => (100 * v).toFixed(2) + '%';

function stateText({ re, im }: { re: number[]; im: number[] }) {
  const n = Math.log2(re.length);
  const parts = re.map((r, i) => ({ i, r, m: im[i], size: Math.hypot(r, im[i]) })).filter((a) => a.size > 0.005).sort((a, b) => b.size - a.size);
  if (parts.length === 1) return `|${parts[0].i.toString(2).padStart(n, '0')}⟩`;
  const text = parts.slice(0, 4).sort((a, b) => a.i - b.i).map((a) => `${complex(a.r, a.m)}|${a.i.toString(2).padStart(n, '0')}⟩`).join(' + ');
  return parts.length > 4 ? text + ' + …' : text;
}

export default function ReadoutTable({ middle, final, noisy }: { middle: Readout[]; final: Readout | null; noisy: boolean }) {
  const rows = [...middle.map((r, i) => ({ when: middle.length > 1 ? `During the circuit, ${i + 1}` : 'During the circuit', r })), ...(final ? [{ when: 'At the end', r: final }] : [])];
  return (
    <section className="stat-card" aria-label="Readout">
      <h2>Readout</h2>
      <div className="stat-scroll">
        <table className="stat">
          <thead>
            <tr>
              <th scope="col">When<small>place in the circuit</small></th>
              <th scope="col">Qubits<small>order of the bits</small></th>
              <th scope="col">Result<small>what the detector read</small></th>
              <th scope="col">Probability<small>chance this result had</small></th>
              <th scope="col">Possible results<small>the most likely ones</small></th>
              {noisy && <th scope="col">Actual state<small>before the readout error</small></th>}
              <th scope="col">What comes next<small>{noisy ? 'the state after the readout' : 'the state, not changed by the readout'}</small></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ when, r }) => (
              <tr key={when}>
                <td>{when}</td>
                <td className="mono">{r.qubits.map((q) => 'q' + q).join(', ')}</td>
                <td className="mono"><b>|{r.result}⟩</b></td>
                <td>{percent(r.probability)}</td>
                <td className="mono">{Object.entries(r.probabilities).filter(([, p]) => p > 0.00005).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, p]) => <div key={k}>|{k}⟩ {percent(p)}</div>)}</td>
                {noisy && <td className="mono">|{r.actual_result}⟩{r.actual_result !== r.result && <div className="wrong">read wrong</div>}</td>}
                <td className="mono">{stateText(r.next_state)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
