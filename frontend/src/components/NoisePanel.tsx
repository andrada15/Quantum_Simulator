import { useState } from 'react';
import { CHANNELS, GATES, NOISE_PARAMS, type Arch, type NoiseParamId } from '../data/model';
import { allowedParams, defaultNoise, noiseHint, parseNoise, type NoiseRule, type NoiseSettings } from '../lib/noise';

const docHref = (name: string) => '#docs/' + encodeURIComponent(name);
const gateLabel = (id: string) => GATES.find((g) => g.id === id)?.label ?? id;
const ruleQubits = (r: NoiseRule) => (r.qubits.length ? r.qubits.map((q) => 'q' + q).join(', ') : 'Every qubit');

export default function NoisePanel({ arch, nq, noise, errors, onChange }: {
  arch: Arch; nq: number; noise: NoiseSettings; errors: string[]; onChange: (n: NoiseSettings) => void;
}) {
  const input = (id: NoiseParamId) => {
    const param = NOISE_PARAMS[id];
    return (
      <label key={id} className="noise-value">{param.short}
        <input value={noise.values[id]} title={'Write ' + noiseHint(param)} aria-label={param.name} aria-invalid={parseNoise(param, noise.values[id]) === null}
          onChange={(e) => onChange({ ...noise, values: { ...noise.values, [id]: e.target.value } })} />
      </label>
    );
  };
  const defaults = defaultNoise(arch);
  const changed = JSON.stringify([noise.on, noise.values]) !== JSON.stringify([defaults.on, defaults.values]);

  return (
    <>
      <div className="chans">
        {CHANNELS.map((c) => {
          const on = !!noise.on[c.id], bad = on && !!arch.forbid[c.id];
          return (
            <div key={c.id} className={'chan-block' + (bad ? ' bad' : '')}>
              <div className="chan">
                <label className="check-row" style={{ fontSize: 13 }}>
                  <input type="checkbox" checked={on} onChange={() => onChange({ ...noise, on: { ...noise.on, [c.id]: !on } })} />
                  <span style={{ flex: 1 }}>{c.name}</span>
                </label>
                <a className="info" href={docHref(c.doc)} aria-label={'About ' + c.name + ' in the docs'}>i</a>
              </div>
              {on && !bad && <div className="noise-values">{c.params.map(input)}</div>}
            </div>
          );
        })}
        {(noise.on.t1 || noise.on.t2) && (
          <div className="chan-block">
            <div className="noise-title">Gate time (used by T1 and T2)</div>
            <div className="noise-values">{input('single_qubit_gate_duration')}{input('multi_qubit_gate_duration')}</div>
          </div>
        )}
      </div>
      {errors.map((e) => <div key={e} className="alert" role="alert">{e}</div>)}
      {changed && <button className="pill-btn" onClick={() => onChange({ ...defaults, rules: noise.rules })}>Reset to {arch.name} values</button>}
      <Rules arch={arch} nq={nq} rules={noise.rules} onChange={(rules) => onChange({ ...noise, rules })} />
    </>
  );
}

function Rules({ arch, nq, rules, onChange }: { arch: Arch; nq: number; rules: NoiseRule[]; onChange: (r: NoiseRule[]) => void }) {
  const [qubits, setQubits] = useState<number[]>([]);
  const [gate, setGate] = useState('');
  const [param, setParam] = useState<NoiseParamId>('bit_flip_probability');
  const [value, setValue] = useState('0.05');
  const options = allowedParams(arch, gate), chosen = options.find((p) => p.id === param) ?? options[0];
  const ok = parseNoise(chosen, value) !== null;
  const picked = qubits.filter((q) => q < nq);
  const add = () => { onChange([...rules, { id: Math.max(0, ...rules.map((r) => r.id)) + 1, qubits: picked, gate, param: chosen.id, value: value.trim() }]); };

  return (
    <div className="rules">
      <div className="chan">
        <div className="noise-title" style={{ flex: 1 }}>Specific qubits and gates</div>
        <a className="info" href={docHref('Noise on chosen qubits and gates')} aria-label="About noise on chosen qubits and gates in the docs">i</a>
      </div>
      {rules.map((r) => (
        <div key={r.id} className="rule">
          <div><b>{ruleQubits(r)}</b> · {r.gate ? gateLabel(r.gate) : 'any gate'}<span>{NOISE_PARAMS[r.param].name} = {r.value}</span></div>
          <button className="round-btn" aria-label={`Remove the rule for ${ruleQubits(r)}`} onClick={() => onChange(rules.filter((x) => x.id !== r.id))}>×</button>
        </div>
      ))}
      {rules.length > 1 && <p className="hint">If two rules match, the lower one wins.</p>}
      <div className="rule-form">
        <div className="rule-qubits" role="group" aria-label="Qubits">
          <button aria-pressed={picked.length === 0} onClick={() => setQubits([])}>All</button>
          {Array.from({ length: nq }, (_, q) => <button key={q} aria-pressed={picked.includes(q)} onClick={() => setQubits(picked.includes(q) ? picked.filter((x) => x !== q) : [...picked, q].sort())}>q{q}</button>)}
        </div>
        <label>Gate
          <select className="sel" value={gate} onChange={(e) => setGate(e.target.value)}>
            <option value="">Any gate</option>
            {GATES.filter((g) => g.kind !== 'read' && g.kind !== 'error').map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </label>
        <label>Noise
          <select className="sel" value={chosen.id} onChange={(e) => { const id = e.target.value as NoiseParamId; if (NOISE_PARAMS[id].kind !== chosen.kind) setValue(arch.val[id] ?? NOISE_PARAMS[id].generic); setParam(id); }}>
            {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label>Value
          <input className="field" value={value} aria-invalid={!ok} title={'Write ' + noiseHint(chosen)} onChange={(e) => setValue(e.target.value)} />
        </label>
        <button className="pill-btn" disabled={!ok} title={ok ? undefined : 'Write ' + noiseHint(chosen)} onClick={add}>Add rule</button>
      </div>
    </div>
  );
}
