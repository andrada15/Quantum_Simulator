import type { Matrix } from '../lib/circuit';
import { MAX_SHOTS } from '../lib/analysis';

export const fixed = (v: number, d = 2) => { const s = v.toFixed(d); return Number(s) === 0 ? (0).toFixed(d) : s.replace('-', '−'); };

export function complex(re: number, im: number) {
  const r = Math.abs(re) > 1e-3 ? fixed(re) : '', i = Math.abs(im) > 1e-3 ? (im < 0 ? '−' : r ? '+' : '') + Math.abs(im).toFixed(2) + 'i' : '';
  return r && i ? `(${r}${i})` : r || i;
}

export function Bars({ values, labels }: { values: number[]; labels: string[] }) {
  return (
    <div className="bars">
      {values.map((p, i) => <div key={labels[i]}><span>{fixed(p)}</span><i style={{ height: Math.max(2, p * 100) }} /><span className="lbl">{labels[i]}</span></div>)}
    </div>
  );
}

export function Amplitudes({ state, labels }: { state: { re: number[]; im: number[] }; labels: string[] }) {
  return (
    <>
      <div className="amp-key"><span><i className="re" />real</span><span><i className="im" />imaginary</span></div>
      <div className="amps">
        {state.re.map((re, i) => (
          <div key={labels[i]}>
            <span>|{labels[i]}⟩</span>
            <div className="track"><i className="re" style={{ width: Math.abs(re) * 100 + '%' }} /><i className="im" style={{ width: Math.abs(state.im[i]) * 100 + '%' }} /></div>
            <span>{fixed(re)} {state.im[i] < -0.005 ? '−' : '+'} {fixed(Math.abs(state.im[i]))}i</span>
          </div>
        ))}
      </div>
    </>
  );
}

const AXES: [number, number, string][] = [[85, 15, '|0⟩'], [85, 144, '|1⟩'], [49, 105, '|+⟩'], [122, 55, '|−⟩'], [152, 92, '|+i⟩'], [18, 66, '|−i⟩']];

export function BlochSphere({ vector, title }: { vector: number[]; title: string }) {
  const [x, y, z] = vector, px = 85 - 27 * x + 46.8 * y, py = 75 + 16 * x + 9.2 * y - 51 * z;
  const name = `Bloch sphere of ${title}: X ${fixed(x)}, Y ${fixed(y)}, Z ${fixed(z)}`;
  return (
    <figure className="bloch">
      <svg viewBox="0 0 170 150" width="170" height="150" role="img" aria-label={name}>
        <title>{`X ${fixed(x)}, Y ${fixed(y)}, Z ${fixed(z)}`}</title>
        <circle cx="85" cy="75" r="54" fill="var(--hover)" stroke="var(--faint)" />
        <path d="M31 75 A54 18.5 0 0 1 139 75" fill="none" stroke="var(--faint)" strokeDasharray="3 3" />
        <path d="M31 75 A54 18.5 0 0 0 139 75" fill="none" stroke="var(--faint)" />
        <path d="M85 24 V126 M58 91 L112 59 M38.2 65.8 L131.8 84.2" fill="none" stroke="var(--wire)" />
        {AXES.map(([ax, ay, t]) => <text key={t} x={ax} y={ay} textAnchor="middle">{t}</text>)}
        <path d={`M85 75 L${px} ${py}`} stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" />
        <circle cx={px} cy={py} r="5" fill="var(--accent)" />
      </svg>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

export function MatrixPlot({ values, labels, limit, title, label }: { values: number[][]; labels: string[]; limit: number; title?: string; label: string }) {
  const dense = labels.length > 9;
  return (
    <div className="matrix-wrap">
      <div className="part">{title}</div>
      <table className={'matrix' + (dense ? ' dense' : '')} aria-label={label}>
        <thead><tr><td />{labels.map((l) => <th key={l} scope="col">{l}</th>)}</tr></thead>
        <tbody>
          {values.map((row, i) => (
            <tr key={labels[i]}>
              <th scope="row">{labels[i]}</th>
              {row.map((v, j) => {
                const pct = Math.min(1, Math.abs(v) / limit) * 62;
                return <td key={labels[j]} title={`${labels[i]}, ${labels[j]}: ${fixed(v, 4)}`}
                  style={{ background: `color-mix(in srgb, var(${v < 0 ? '--div-neg' : '--div-pos'}) ${pct.toFixed(1)}%, var(--heat-lo))` }}>{dense ? '' : fixed(v)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DensityPlot({ rho, labels, limit, label }: { rho: Matrix; labels: string[]; limit: number; label: string }) {
  return (
    <div className="matrix-pair">
      <MatrixPlot values={rho.re} labels={labels} limit={limit} title="Real" label={label + ', real'} />
      <MatrixPlot values={rho.im} labels={labels} limit={limit} title="Imaginary" label={label + ', imaginary'} />
    </div>
  );
}

const DECADES = ['1', '0.1', '0.01', '10⁻³', '10⁻⁴', '10⁻⁵', '10⁻⁶', '10⁻⁷'];
const chartX = (n: number) => 66 + 69 * Math.log10(n);
const chartY = (e: number) => 12 - 28.3 * Math.max(-7, Math.log10(Math.max(e, 1e-12)));
const errorText = (e: number) => (e < 0.001 ? Math.max(e, 0).toExponential(1).replace('-', '−') : fixed(e, 4));

export function AccuracyChart({ points, shots }: { points: { shots: number; error: number }[]; shots: number }) {
  const last = points.find((p) => p.shots === shots);
  const near = chartX(shots) < 190;
  return (
    <svg className="chart" viewBox="0 0 520 250" role="img" aria-label={'Reconstruction error by number of shots' + (last ? `; at ${shots} shots the error is ${errorText(last.error)}` : '')}>
      {DECADES.map((t, i) => <g key={t}><line x1="56" x2="500" y1={12 + 28.3 * i} y2={12 + 28.3 * i} stroke="var(--line)" /><text x="48" y={16 + 28.3 * i} textAnchor="end">{t}</text></g>)}
      {[0, 1, 2, 3, 4, 5, 6].map((k) => <text key={k} x={66 + 69 * k} y="230" textAnchor="middle">{10 ** k}</text>)}
      <text className="axis" x={chartX(MAX_SHOTS ** 0.5)} y="247" textAnchor="middle">Number of shots</text>
      <polyline fill="none" stroke="var(--accent)" strokeWidth="2" points={points.map((p) => `${chartX(p.shots)},${chartY(p.error)}`).join(' ')} />
      {points.filter((p) => p !== last).map((p) => (
        <circle key={p.shots} cx={chartX(p.shots)} cy={chartY(p.error)} r="4.5" fill="var(--accent)"><title>{`${p.shots} shots, error ${errorText(p.error)}`}</title></circle>
      ))}
      {last && (
        <>
          <circle cx={chartX(shots)} cy={chartY(last.error)} r="8" fill="var(--paper)" stroke="var(--g-user-solid)" strokeWidth="3" />
          <text className="mark" x={chartX(shots) + (near ? 14 : -14)} y={chartY(last.error) + (near ? -8 : 19)} textAnchor={near ? 'start' : 'end'}>error {errorText(last.error)}</text>
        </>
      )}
    </svg>
  );
}
