import { CHANNELS, NOISE_PARAMS, type Arch, type ChanId, type NoiseParam, type NoiseParamId } from '../data/model';

export interface NoiseRule { id: number; qubits: number[]; gate: string; param: NoiseParamId; value: string }
export interface NoiseSettings { on: Partial<Record<ChanId, boolean>>; values: Record<NoiseParamId, string>; rules: NoiseRule[] }

const PARAMS = Object.values(NOISE_PARAMS);
const UNITS: Record<string, number> = { '': 1, s: 1, ms: 1e-3, 'µs': 1e-6, 'μs': 1e-6, us: 1e-6, ns: 1e-9 };

export const defaultNoise = (arch: Arch): NoiseSettings => ({
  on: { ...arch.on },
  values: Object.fromEntries(PARAMS.map((p) => [p.id, arch.val[p.id] ?? p.generic])) as Record<NoiseParamId, string>,
  rules: [],
});

export function parseNoise(param: NoiseParam, text: string): number | null {
  const m = /^(-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*(%|[a-zµμ]*)$/i.exec(text.trim());
  if (!m) return null;
  const v = Number(m[1]), unit = m[2];
  if (param.kind === 'time') return UNITS[unit] !== undefined && v > 0 ? v * UNITS[unit] : null;
  if (param.kind === 'angle') return unit === '' || unit === 'rad' ? v : null;
  const p = unit === '%' ? v / 100 : v;
  return (unit === '' || unit === '%') && p >= 0 && p <= 1 ? p : null;
}

export const noiseHint = (param: NoiseParam) => param.kind === 'time' ? 'a time such as 80 µs, 250 ns or 1.5 ms'
  : param.kind === 'angle' ? 'an angle in radians' : 'a probability from 0 to 1, or a percentage such as 2%';

export const allowedParams = (arch: Arch, gate: string) => PARAMS.filter((p) => {
  const channel = CHANNELS.find((c) => c.params.includes(p.id));
  return !(channel && arch.forbid[channel.id]) && !(gate && p.id === 'readout_error_probability');
});
export const allowedRules = (arch: Arch, rules: NoiseRule[]) => arch.preset ? rules.filter((r) => allowedParams(arch, r.gate).some((p) => p.id === r.param)) : rules;

export function noiseErrorsOf(arch: Arch, noise: NoiseSettings): string[] {
  if (!arch.preset) return [];
  const active = CHANNELS.filter((c) => noise.on[c.id]);
  const forbidden = active.filter((c) => arch.forbid[c.id]).map((c) => arch.forbid[c.id]!);
  const used = [...active.flatMap((c) => c.params), ...(noise.on.t1 || noise.on.t2 ? ['single_qubit_gate_duration', 'multi_qubit_gate_duration'] as const : [])];
  const wrong = used.filter((id) => parseNoise(NOISE_PARAMS[id], noise.values[id]) === null).map((id) => `${NOISE_PARAMS[id].name}: write ${noiseHint(NOISE_PARAMS[id])}`);
  const t1 = parseNoise(NOISE_PARAMS.relaxation_time, noise.values.relaxation_time), t2 = parseNoise(NOISE_PARAMS.coherence_time, noise.values.coherence_time);
  const physical = noise.on.t1 && noise.on.t2 && t1 !== null && t2 !== null && t2 > 2 * t1 ? ['T2 cannot be longer than 2 × T1'] : [];
  return [...forbidden, ...wrong, ...physical];
}

export function noisePython(arch: Arch, noise: NoiseSettings) {
  if (!arch.preset) return 'None';
  const value = (id: NoiseParamId) => parseNoise(NOISE_PARAMS[id], noise.values[id]);
  const args: string[] = [];
  CHANNELS.filter((c) => noise.on[c.id]).forEach((c) => c.params.forEach((id) => args.push(`${id}=${value(id)}`)));
  if (noise.on.t1 && !noise.on.t2) args.push(`coherence_time=${2 * value('relaxation_time')!}`);
  if (noise.on.t1 || noise.on.t2) args.push(`single_qubit_gate_duration=${value('single_qubit_gate_duration')}`, `multi_qubit_gate_duration=${value('multi_qubit_gate_duration')}`);
  const lines = [`_nm = NoiseModel(${[`"${arch.preset}"`, ...args].join(', ')})`];
  noise.rules.forEach((r) => lines.push(`_nm.assign_noise(qubits=${r.qubits.length ? `[${r.qubits.join(', ')}]` : 'None'}, gates=${r.gate ? `"${r.gate}"` : 'None'}, ${r.param}=${parseNoise(NOISE_PARAMS[r.param], r.value)})`));
  return [...lines, '_nm'].join('\n');
}
