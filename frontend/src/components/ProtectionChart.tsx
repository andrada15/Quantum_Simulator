export const SERIES = [
  { name: 'Unprotected', color: 'var(--muted)', dash: '6 5' },
  { name: 'Bit-flip code', color: 'var(--accent)', dash: undefined },
  { name: 'Phase-flip code', color: 'var(--g-user-solid)', dash: undefined },
];

const X = (p: number) => 56 + 900 * p;
const Y = (f: number, low: number) => 14 + 210 * (1 - f) / (1 - low);

export default function ProtectionChart({ levels, lines }: { levels: number[]; lines: Record<string, number[]> }) {
  const low = Math.min(0.5, Math.floor(10 * Math.min(...Object.values(lines).flat()) + 1e-9) / 10);
  const ticks = Array.from({ length: Math.round((1 - low) * 10) + 1 }, (_, i) => 1 - i / 10);
  return (
    <figure className="protection">
      <svg className="chart" viewBox="0 0 520 262" role="img" aria-label="Fidelity by error probability, with and without the codes">
        {ticks.map((t) => <g key={t}><line x1="56" x2="506" y1={Y(t, low)} y2={Y(t, low)} stroke="var(--line)" /><text x="48" y={Y(t, low) + 4} textAnchor="end">{Math.round(100 * t)}%</text></g>)}
        {[0, 0.1, 0.2, 0.3, 0.4, 0.5].map((p) => <text key={p} x={X(p)} y="242" textAnchor="middle">{100 * p}%</text>)}
        <text className="axis" x="281" y="259" textAnchor="middle">Error probability on each qubit</text>
        {SERIES.map((s) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} points={levels.map((p, i) => `${X(p)},${Y(lines[s.name][i], low)}`).join(' ')} />
            {levels.map((p, i) => <circle key={p} cx={X(p)} cy={Y(lines[s.name][i], low)} r="4" fill={s.color}><title>{`${s.name}: ${(100 * lines[s.name][i]).toFixed(2)}% at ${Math.round(100 * p)}% errors`}</title></circle>)}
          </g>
        ))}
      </svg>
      <figcaption>{SERIES.map((s) => <span key={s.name}><svg width="24" height="8" aria-hidden="true"><line x1="0" x2="24" y1="4" y2="4" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} /></svg>{s.name}</span>)}</figcaption>
    </figure>
  );
}
