import type { ReactNode } from 'react';
import { COPIES, type Pauli } from '../lib/correction';

const ROW = 38, TOP = 44;
const y = (q: number) => TOP + q * ROW;

function Gate({ x, q, text, tone = 'one' }: { x: number; q: number; text: string; tone?: string }) {
  return <g><rect x={x - 14} y={y(q) - 14} width="28" height="28" rx="5" fill={`var(--g-${tone})`} stroke={`var(--g-${tone}-line)`} /><text x={x} y={y(q) + 4.5} textAnchor="middle" fill={`var(--g-${tone}-ink)`}>{text}</text></g>;
}
function Cnot({ x, c, t }: { x: number; c: number; t: number }) {
  return <g stroke="var(--g-two-solid)" strokeWidth="2" fill="none"><line x1={x} x2={x} y1={y(c)} y2={y(t) + (t > c ? 9 : -9)} /><circle cx={x} cy={y(c)} r="4" fill="var(--g-two-solid)" /><circle cx={x} cy={y(t)} r="9" fill="var(--paper)" /><path d={`M${x - 9} ${y(t)}h18M${x} ${y(t) - 9}v18`} /></g>;
}

export default function CodeCircuit({ qubit, phase, error, syndrome, corrected, gate }: { qubit: number; phase: boolean; error: string | null; syndrome: string | null; corrected: number | null; gate: Pauli }) {
  const parts: ReactNode[] = [], stages: { name: string; from: number; to: number }[] = [];
  let x = 86, id = 0;
  const cnot = (c: number, t: number) => { parts.push(<Cnot key={id++} x={x} c={c} t={t} />); x += 34; };
  const basis = () => { if (!phase) return; [0, 1, 2].forEach((q) => parts.push(<Gate key={id++} x={x} q={q} text="H" />)); x += 40; };
  const stage = (name: string, draw: () => void) => { const from = x - 24; draw(); stages.push({ name, from, to: Math.max(x - 14, from + 84) }); x = Math.max(x - 14, from + 84) + 34; };

  stage('Encoding', () => { cnot(0, 1); cnot(0, 2); basis(); });
  stage(error ? 'Error' : 'Noise', () => { x += 18; [...(error ?? '???')].forEach((e, q) => { if (e !== 'I') parts.push(<Gate key={id++} x={x} q={q} text={e} tone="user" />); }); x += 34; });
  stage('Syndrome', () => {
    basis(); cnot(0, 3); cnot(1, 3); cnot(1, 4); cnot(2, 4); basis();
    [3, 4].forEach((q, i) => parts.push(<Gate key={id++} x={x} q={q} text={syndrome?.[i] ?? '?'} tone="three" />)); x += 34;
  });
  const readX = x;
  stage('Correction', () => { x += 18; if (corrected !== null) parts.push(<Gate key={id++} x={x} q={corrected} text={gate} />); x += 34; });
  stage('Decoding', () => { basis(); cnot(0, 2); cnot(0, 1); });
  const width = x + 4;

  return (
    <div className="stat-scroll">
      <svg className="code-circuit" width={width} height={y(4) + 30} viewBox={`0 0 ${width} ${y(4) + 30}`} role="img" aria-label="Circuit of the code: encoding, error, syndrome, correction and decoding">
        {stages.map((s) => <g key={s.name}><rect x={s.from} y="22" width={s.to - s.from} height={y(4) - 2} rx="6" fill="var(--hover)" /><text className="stage-name" x={(s.from + s.to) / 2} y="15" textAnchor="middle">{s.name}</text></g>)}
        {[0, 1, 2, 3, 4].map((q) => <g key={q}><text x="6" y={y(q) + 4.5}>{q < 3 ? `q${qubit}${COPIES[q]}` : `s${q - 2} |0⟩`}</text><line x1="60" x2={q < 3 ? width - 8 : readX - 70} y1={y(q)} y2={y(q)} stroke="var(--wire)" strokeWidth="1.5" /></g>)}
        {parts}
      </svg>
    </div>
  );
}
