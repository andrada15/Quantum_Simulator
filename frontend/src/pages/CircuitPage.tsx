import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TopBar, { useDismiss } from '../components/TopBar';
import { ARCHS, CHANNELS, GATES, GATE_GROUPS, MEASURES, OUTPUTS, type ArchId, type ChanId, type OutId } from '../data/model';
import { KNOWN, MARK, fits, fromJSON, gateDef, measurePython, newUid, noisePython, occupied, runProgram, toJSON, type Matrix, type Placed } from '../lib/circuit';
import { loadPython, runPython } from '../lib/python';

const COL_W = 72, ROW_H = 64, LEFT = 84, COLS = 6, TILE = 46;   // COLS: minimum time steps shown; the sheet grows as you add gates
const docHref = (name: string) => '#docs/' + encodeURIComponent(name);

type Drag = { type: 'new'; gate: string } | { type: 'move'; uid: string } | null;
interface Results { result: unknown; state_re: number[]; state_im: number[]; probs: number[]; rho_abs: number[][] | null; purity: number }

export default function CircuitPage() {
  // ----- circuit -----
  const [nq, setNq] = useState(3);
  const [init, setInit] = useState<number[]>([0, 0, 0]);
  const [gates, setGates] = useState<Placed[]>([
    { uid: newUid(), gate: 'H', q: 0, col: 0, span: 1 },
    { uid: newUid(), gate: 'CNOT', q: 0, col: 1, span: 2 },
  ]);
  const [selected, setSelected] = useState<string | null>(null);
  const [hint, setHint] = useState<{ q: number; col: number; span: number } | null>(null);
  const drag = useRef<Drag>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<null | { kind: 'CUSTOM' | 'CU'; q: number; col: number }>(null);

  // ----- choices -----
  const [arch, setArch] = useState<ArchId>('transmon');
  const [chanOn, setChanOn] = useState<Partial<Record<ChanId, boolean>>>(ARCHS[1].on);
  const [measId, setMeasId] = useState('proj');
  const [params, setParams] = useState<Record<string, Record<string, string>>>(() => Object.fromEntries(MEASURES.map((m) => [m.id, Object.fromEntries(m.params.map((p) => [p.key, p.value]))])));
  const [outOn, setOutOn] = useState<Record<OutId, boolean>>({ view3d: true, state: false, probs: true, amps: false, density: false, purity: true });
  const [pop, setPop] = useState<'' | 'arch' | 'meas' | 'out' | 'io'>('');
  const [open, setOpen] = useState<'gates' | 'noise' | 'tools' | ''>('gates');

  // ----- run -----
  const [running, setRunning] = useState(false);
  const [pyStatus, setPyStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [results, setResults] = useState<Results | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const archDef = ARCHS.find((a) => a.id === arch)!;
  const meas = MEASURES.find((m) => m.id === measId)!;
  const noiseErrors = CHANNELS.filter((c) => chanOn[c.id] && archDef.forbid[c.id]).map((c) => archDef.forbid[c.id]!);
  const usedCols = Math.max(COLS, ...gates.map((g) => g.col + 3));

  // start loading Python in the background so the first Run is quicker
  useEffect(() => { setPyStatus('loading'); loadPython().then(() => setPyStatus('ready'), () => setPyStatus('error')); }, []);

  const closePop = useCallback(() => setPop(''), []);
  const popRef = useDismiss(pop !== '', closePop);

  // ----- qubit count: gates that would no longer fit are removed -----
  const changeNq = (n: number) => {
    const m = Math.min(6, Math.max(1, n));
    setNq(m); setInit((v) => Array.from({ length: m }, (_, i) => v[i] ?? 0));
    setGates((gs) => gs.filter((g) => Math.max(...occupied(g)) < m)); setResults(null);
  };

  // ----- drag and drop -----
  const cellAt = (e: React.DragEvent) => {
    const r = gridRef.current!.getBoundingClientRect();
    return { col: Math.floor((e.clientX - r.left - LEFT) / COL_W), q: Math.floor((e.clientY - r.top) / ROW_H) };
  };
  const spanOf = (d: Drag) => (d?.type === 'new' ? gateDef(d.gate).span : gates.find((g) => g.uid === (d as any)?.uid)?.span ?? 1);
  const onDragOver = (e: React.DragEvent) => {
    const d = drag.current; if (!d) return;
    const { col, q } = cellAt(e); const span = spanOf(d);
    const moving = d.type === 'move' ? gates.find((g) => g.uid === d.uid) : undefined;
    const ok = moving?.gate === 'CU' ? fitsCU(moving, col) : fits(gates, { q, col, span, uid: moving?.uid }, nq, usedCols + 1);
    if (ok) { e.preventDefault(); e.dataTransfer.dropEffect = d.type === 'new' ? 'copy' : 'move'; setHint({ q: moving?.gate === 'CU' ? Math.min(moving.control!, moving.target!) : q, col, span: moving?.gate === 'CU' ? occupied(moving).length : span }); }
    else { e.dataTransfer.dropEffect = 'none'; setHint(null); }   // not allowed: the browser shows the no-drop cursor
  };
  const fitsCU = (g: Placed, col: number) => !gates.some((o) => o.uid !== g.uid && o.col === col && occupied(o).some((w) => occupied(g).includes(w))) && col >= 0;
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); const d = drag.current; setHint(null); drag.current = null; if (!d) return;
    const { col, q } = cellAt(e);
    if (d.type === 'move') { setGates((gs) => gs.map((g) => (g.uid === d.uid ? { ...g, col, q: g.gate === 'CU' ? g.q : q } : g))); setResults(null); return; }
    if (d.gate === 'CUSTOM' || d.gate === 'CU') { setDialog({ kind: d.gate, q, col }); return; }
    const def = gateDef(d.gate);
    setGates((gs) => [...gs, { uid: newUid(), gate: def.id, q, col, span: def.span }]); setResults(null);
  };
  const removeGate = (uid: string) => { setGates((gs) => gs.filter((g) => g.uid !== uid)); setSelected(null); setResults(null); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (selected && (e.key === 'Delete' || e.key === 'Backspace') && !(e.target as HTMLElement).closest('input, textarea')) removeGate(selected); };
    document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key);
  }, [selected]);

  // ----- run -----
  const run = async () => {
    setRunning(true); setRunError(null);
    try {
      const json = toJSON(nq, init, gates);
      const noisy = arch !== 'ideal';
      const code = runProgram({ json, noise: noisePython(arch, chanOn), measure: measurePython(measId, params[measId]), noisy, shots: noisy ? 400 : 0 });
      const { out, error } = await runPython(code);
      if (error) { setRunError(error); setResults(null); }
      else { const line = out.split('\n').find((l) => l.startsWith(MARK)); setResults(line ? JSON.parse(line.slice(MARK.length)) : null); }
      setPyStatus('ready');
    } catch (e: any) { setRunError(String(e?.message ?? e)); setPyStatus('error'); }
    setRunning(false);
  };

  // ----- import / export -----
  const fileRef = useRef<HTMLInputElement>(null);
  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(toJSON(nq, init, gates), null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'circuit.json'; a.click(); URL.revokeObjectURL(a.href); setPop('');
  };
  const importJSON = async (f: File) => {
    try { const c = fromJSON(JSON.parse(await f.text())); setNq(c.nq); setInit(c.init); setGates(c.gates); setResults(null); setRunError(null); }
    catch (e: any) { setRunError('Could not import: ' + (e?.message ?? e)); }
    setPop('');
  };

  // ----- gate tools -----
  const [toolGate, setToolGate] = useState('H_gate()');
  const [toolOut, setToolOut] = useState('');
  const runTool = async (expr: string) => {
    setToolOut('…');
    const { out, error } = await runPython(`np.set_printoptions(precision=3, suppress=True)\n_g = ${toolGate}\nprint(${expr})`);
    setToolOut(error ?? out);
  };

  const outNames = OUTPUTS.filter((o) => outOn[o.id]).map((o) => o.short);
  const stripH = nq <= 2 ? 120 : nq === 3 ? 108 : nq === 4 ? 96 : 84;
  const nqRes = results ? Math.log2(results.probs.length) : 0;

  return (
    <div className="app">
      <TopBar page="circuit">
        <div className="vsep" />
        <div className="stepper">
          <span className="tiny-label">QUBITS</span>
          <button aria-label="Remove qubit" onClick={() => changeNq(nq - 1)} disabled={nq <= 1}>−</button>
          <span className="val">{nq}</span>
          <button aria-label="Add qubit" onClick={() => changeNq(nq + 1)} disabled={nq >= 6}>+</button>
        </div>
        <div className="vsep" />
        <div ref={popRef} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div className="pop-wrap">
            <button className="pick" aria-haspopup="true" aria-expanded={pop === 'arch'} onClick={() => setPop(pop === 'arch' ? '' : 'arch')}>
              <span className="tiny-label">ARCH</span><b>{archDef.name}</b><Chevron />
            </button>
            {pop === 'arch' && (
              <div className="popover" role="dialog" aria-label="Choose an architecture">
                {ARCHS.map((a) => (
                  <div key={a.id} className={'pop-row' + (a.id === arch ? ' on' : '')}>
                    <button onClick={() => { setArch(a.id); setChanOn({ ...a.on }); setPop(''); setResults(null); }}>
                      <span className="two-line"><b>{a.name}</b><span>{a.sub}</span></span>
                    </button>
                    <a className="info" href={docHref(a.doc)} aria-label={'About ' + a.name + ' in the docs'}>i</a>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="pop-wrap">
            <button className="pick" aria-haspopup="true" aria-expanded={pop === 'meas'} onClick={() => setPop(pop === 'meas' ? '' : 'meas')}>
              <span className="tiny-label">MEAS</span><b>{meas.name}</b><Chevron />
            </button>
            {pop === 'meas' && (
              <div className="popover" role="dialog" aria-label="Choose a measurement">
                {MEASURES.map((m) => (
                  <div key={m.id} className={'pop-row' + (m.id === measId ? ' on' : '')}>
                    <button onClick={() => { setMeasId(m.id); setResults(null); }}><span className={'radio' + (m.id === measId ? ' on' : '')} />{m.name}</button>
                    <a className="info" href={docHref(m.doc)} aria-label={'About ' + m.name + ' in the docs'}>i</a>
                  </div>
                ))}
                <div className="params">
                  <code style={{ fontSize: 12, color: 'var(--accent)' }}>{meas.fn}</code>
                  {meas.params.map((p) => (
                    <label key={p.key}>{p.label}
                      <input value={params[measId][p.key]} onChange={(e) => setParams({ ...params, [measId]: { ...params[measId], [p.key]: e.target.value } })} />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="pop-wrap">
            <button className="pick" aria-haspopup="true" aria-expanded={pop === 'out'} onClick={() => setPop(pop === 'out' ? '' : 'out')}>
              <span className="tiny-label">OUT</span><b>{outNames.length ? outNames.slice(0, 2).join(', ') + (outNames.length > 2 ? ' +' + (outNames.length - 2) : '') : 'None'}</b><Chevron />
            </button>
            {pop === 'out' && (
              <div className="popover" role="dialog" aria-label="Choose outputs">
                {OUTPUTS.map((o) => (
                  <div key={o.id} className="pop-row">
                    <label className="check-row">
                      <input type="checkbox" checked={outOn[o.id]} onChange={() => setOutOn({ ...outOn, [o.id]: !outOn[o.id] })} />
                      <span className="two-line"><b style={{ fontWeight: 500 }}>{o.name}</b><code style={{ fontSize: 11, color: 'var(--muted)' }}>{o.fn}</code></span>
                    </label>
                    <a className="info" href={docHref(o.doc)} aria-label={'About ' + o.name + ' in the docs'}>i</a>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="spacer" />
          <div className="pop-wrap">
            <button className="round-btn" aria-label="Import or export the circuit" title="Import / Export" aria-expanded={pop === 'io'} onClick={() => setPop(pop === 'io' ? '' : 'io')}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M5 2v9M2.5 8.5L5 11l2.5-2.5M11 14V5M8.5 7.5L11 5l2.5 2.5" /></svg>
            </button>
            {pop === 'io' && (
              <div className="popover right" role="menu" style={{ width: 210 }}>
                <button className="menu-plain" role="menuitem" onClick={() => fileRef.current?.click()}>Import circuit (JSON)</button>
                <button className="menu-plain" role="menuitem" onClick={exportJSON}>Export circuit (JSON)</button>
              </div>
            )}
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && importJSON(e.target.files[0])} />
          </div>
        </div>
        <div className="spacer" />
        <button className="run-btn" onClick={run} disabled={running || noiseErrors.length > 0} title={noiseErrors.length ? 'Fix the noise error first' : ''}>
          <svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M3 2l9 5-9 5z" /></svg>{running ? 'Running…' : 'Run'}
        </button>
      </TopBar>

      <div className="body">
        {/* ---------- left panel ---------- */}
        <aside className="side" aria-label="Building blocks">
          <Acc id="gates" open={open} setOpen={setOpen} title="Gates" summary={`${GATES.length} gates · drag onto the circuit`}>
            <div className="hint">Drag a gate onto a wire. A gate that doesn’t fit can’t be dropped. Click a placed gate and press Delete to remove it.</div>
            {GATE_GROUPS.map((g) => (
              <div key={g.kind} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="group-title">{g.title}</div>
                <div className="tiles">
                  {GATES.filter((x) => x.kind === g.kind).map((x) => (
                    <button key={x.id} className={'tile ' + x.kind} title={x.tip} draggable
                      onDragStart={(e) => { drag.current = { type: 'new', gate: x.id }; e.dataTransfer.setData('text/plain', x.id); e.dataTransfer.effectAllowed = 'copy'; }}
                      onDragEnd={() => { drag.current = null; setHint(null); }}>{x.label}</button>
                  ))}
                </div>
              </div>
            ))}
          </Acc>
          <Acc id="noise" open={open} setOpen={setOpen} title="Noise"
            summary={arch === 'ideal' ? 'None' : `${archDef.name} · ${CHANNELS.filter((c) => chanOn[c.id]).length} channels${noiseErrors.length ? ' · error' : ''}`} error={noiseErrors.length > 0}>
            {arch === 'ideal' ? <div className="note">The ideal simulator has no noise.</div> : (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {CHANNELS.map((c) => {
                    const on = !!chanOn[c.id], bad = on && !!archDef.forbid[c.id];
                    return (
                      <div key={c.id} className={'chan' + (bad ? ' bad' : '')}>
                        <label className="check-row" style={{ fontSize: 13 }}>
                          <input type="checkbox" checked={on} onChange={() => { setChanOn({ ...chanOn, [c.id]: !on }); setResults(null); }} />
                          <span style={{ flex: 1 }}>{c.name}</span>
                          <span className="v">{on ? archDef.val[c.id] ?? c.generic ?? '' : ''}</span>
                        </label>
                        <a className="info" href={docHref(c.doc)} aria-label={'About ' + c.name + ' in the docs'}>i</a>
                      </div>
                    );
                  })}
                </div>
                {noiseErrors.map(([t, b]) => <div key={t} className="alert" role="alert"><strong style={{ display: 'block' }}>{t}</strong>{b}</div>)}
              </>
            )}
          </Acc>
          <Acc id="tools" open={open} setOpen={setOpen} title="Gate tools" summary="Determinant, eigenvalues, export…">
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--ink-2)' }}>Gate
              <select className="sel" value={toolGate} onChange={(e) => { setToolGate(e.target.value); setToolOut(''); }}>
                {['H_gate()', 'X_gate()', 'Y_gate()', 'Z_gate()', 'S_gate()', 'T_gate()'].map((g) => <option key={g} value={g}>{g.replace('_gate()', '')}</option>)}
                <option value="np.array([[1,0,0,0],[0,1,0,0],[0,0,0,1],[0,0,1,0]])">CNOT</option>
              </select>
            </label>
            <div className="tiles">
              {[['Determinant', 'np.round(compute_determinant(_g), 3)'], ['Transpose', 'compute_transpose(_g)'], ['Adjoint', 'compute_adjoint(_g)'], ['Rank', 'compute_rank(_g)'],
                ['Eigenvalues', 'np.round(get_eigen(_g)[0], 3)'], ['Unitary?', 'is_valid_gate(_g)']].map(([n, ex]) => (
                <button key={n} className="pill-btn" onClick={() => runTool(ex)}>{n}</button>
              ))}
            </div>
            {toolOut && <div className="mono-box">{toolOut}</div>}
          </Acc>
        </aside>

        {/* ---------- circuit sheet ---------- */}
        <main className="main-col">
          <section className="sheet" aria-label="Circuit" onClick={(e) => { if (e.target === e.currentTarget) setSelected(null); }}>
            <div ref={gridRef} className="grid" style={{ height: nq * ROW_H, width: LEFT + usedCols * COL_W + 130 }}
              onDragOver={onDragOver} onDrop={onDrop} onDragLeave={(e) => { if (!gridRef.current!.contains(e.relatedTarget as Node)) setHint(null); }}>
              {Array.from({ length: nq }, (_, i) => (
                <div key={i} className="wire-row" style={{ top: i * ROW_H }}>
                  <span className="lbl">q{i}</span>
                  <button className="init" title="Click to switch the starting value" onClick={() => { const v = [...init]; v[i] = v[i] ? 0 : 1; setInit(v); setResults(null); }}>|{init[i]}⟩</button>
                  <div className="line" />
                </div>
              ))}
              {hint && <div className="cell-hint ok" style={{ left: LEFT + hint.col * COL_W + 3, top: hint.q * ROW_H + 3, width: COL_W - 6, height: hint.span * ROW_H - 6 }} />}
              {gates.map((g) => <GateView key={g.uid} g={g} selected={selected === g.uid} onSelect={() => setSelected(g.uid)} onRemove={() => removeGate(g.uid)}
                onDragStart={(e) => { drag.current = { type: 'move', uid: g.uid }; e.dataTransfer.setData('text/plain', g.uid); e.dataTransfer.effectAllowed = 'move'; }}
                onDragEnd={() => { drag.current = null; setHint(null); }} />)}
              <a className="meas-block" href={docHref(meas.doc)} title="About this measurement"
                style={{ left: LEFT + usedCols * COL_W + 8, top: 6, width: 110, height: nq * ROW_H - 12, textDecoration: 'none' }}>
                <svg width="26" height="18" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 17a11 11 0 0 1 22 0" /><path d="M14 17l6-9" /></svg>
                {meas.name}
              </a>
            </div>

            {(results || runError || running || pyStatus === 'loading') && (
              <div className="results">
                {running && <div className="loading">{pyStatus === 'ready' ? 'Running…' : 'Starting Python in your browser… the first run takes a few seconds.'}</div>}
                {!running && runError && <div style={{ flex: 1 }}><div className="k">Error</div><pre className="mono-box" style={{ background: 'var(--danger-bg)', color: 'var(--danger-ink)' }}>{runError}</pre></div>}
                {!running && !results && !runError && pyStatus === 'loading' && <div className="loading">Starting Python in your browser…</div>}
                {!running && results && (
                  <>
                    <div style={{ flex: '1 1 200px' }}>
                      <div className="k">{meas.name} · {archDef.name}</div>
                      <div className="big">{formatResult(results.result)}</div>
                    </div>
                    {outOn.purity && <div style={{ flex: '0 1 180px' }}><div className="k">Purity Tr(ρ²){arch !== 'ideal' ? ' · 400 shots' : ''}</div><div className="big">{results.purity.toFixed(3)}</div></div>}
                    {outOn.probs && (nqRes <= 4 ? (
                      <div style={{ flex: '2 1 340px' }}>
                        <div className="k">Probabilities before measuring</div>
                        <div className="bars">{results.probs.map((p, i) => <div key={i}><span>{p.toFixed(2)}</span><i style={{ height: Math.max(2, p * 80) }} /></div>)}</div>
                        <div className="bar-labels">{results.probs.map((_, i) => <span key={i}>{i.toString(2).padStart(nqRes, '0')}</span>)}</div>
                      </div>) : <div><div className="k">Probabilities</div><div className="loading">Too many states to chart; see the state vector.</div></div>)}
                    {outOn.amps && nqRes <= 4 && (
                      <div style={{ flex: '2 1 340px' }}>
                        <div className="k">Amplitudes · <span style={{ color: 'var(--accent)' }}>real</span> / <span style={{ color: 'var(--g-user-solid)' }}>imaginary</span></div>
                        <div className="bars" style={{ alignItems: 'center', borderBottom: 0 }}>{results.state_re.map((re, i) => (
                          <div key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, justifyContent: 'center' }}>
                            <i style={{ width: 8, height: Math.abs(re) * 50 + 1, transform: `translateY(${re < 0 ? 25 * Math.abs(re) : -25 * Math.abs(re)}px)` }} />
                            <i style={{ width: 8, height: Math.abs(results.state_im[i]) * 50 + 1, background: 'var(--g-user-solid)', transform: `translateY(${results.state_im[i] < 0 ? 25 * Math.abs(results.state_im[i]) : -25 * Math.abs(results.state_im[i])}px)` }} />
                          </div>))}</div>
                        <div className="bar-labels">{results.state_re.map((_, i) => <span key={i}>{i.toString(2).padStart(nqRes, '0')}</span>)}</div>
                      </div>)}
                    {outOn.state && (
                      <div style={{ flex: '1 1 260px' }}>
                        <div className="k">State vector before measuring</div>
                        <div className="state-list">{results.state_re.map((re, i) => ({ i, re, im: results.state_im[i] })).filter((a) => Math.abs(a.re) + Math.abs(a.im) > 1e-3)
                          .map((a) => <div key={a.i}>{fmtC(a.re, a.im)} |{a.i.toString(2).padStart(nqRes, '0')}⟩</div>)}</div>
                      </div>)}
                    {outOn.density && (results.rho_abs ? (
                      <div style={{ flex: '1 1 260px' }}>
                        <div className="k">Density matrix |ρ|</div>
                        <div className="heat" style={{ gridTemplateColumns: `repeat(${results.rho_abs.length}, minmax(26px, 1fr))` }}>
                          {results.rho_abs.flatMap((row, i) => row.map((v, j) => <span key={i + '-' + j} style={{ background: v > 0.25 ? 'var(--heat-hi)' : v > 0.01 ? 'var(--heat-mid)' : 'var(--heat-lo)', color: v > 0.25 ? 'var(--heat-hi-ink)' : 'var(--ink-2)' }}>{v.toFixed(2)}</span>))}
                        </div>
                      </div>) : <div><div className="k">Density matrix</div><div className="loading">Shown up to 3 qubits.</div></div>)}
                  </>
                )}
              </div>
            )}
          </section>

          {outOn.view3d && (
            <section className="strip" style={{ height: stripH }} aria-label="3D view">
              <img src={import.meta.env.BASE_URL + 'transmon-cnot.jpg'} alt="Preview of the 3D view: the transmon chip during a CNOT gate" />
              <b>3D view · {archDef.name}{arch !== 'transmon' && <span style={{ fontWeight: 400, color: 'var(--muted)' }}> · coming next</span>}</b>
              <a className="dark-btn" href="#3d" aria-disabled={arch !== 'transmon'}>
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M8 1.5l6 3.2v6.6L8 14.5 2 11.3V4.7z" /><path d="M2 4.7l6 3.2 6-3.2M8 7.9v6.6" /></svg>View in 3D
              </a>
            </section>
          )}
        </main>
      </div>

      {dialog && <GateDialog kind={dialog.kind} nq={nq} q={dialog.q} onCancel={() => setDialog(null)} onPlace={(p) => {
        const cand: Placed = { uid: newUid(), col: dialog.col, ...p } as Placed;
        const ok = cand.gate === 'CU' ? fitsCU(cand, cand.col) : fits(gates, cand, nq, usedCols + 1);
        if (!ok) return 'It doesn’t fit there: it would overlap another gate or go past the last qubit.';
        setGates((gs) => [...gs, cand]); setDialog(null); setResults(null); return null;
      }} />}
    </div>
  );
}

function Chevron() { return <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M3 4.5l3 3 3-3" /></svg>; }

function Acc({ id, open, setOpen, title, summary, error, children }: { id: 'gates' | 'noise' | 'tools'; open: string; setOpen: (v: any) => void; title: string; summary: string; error?: boolean; children: React.ReactNode }) {
  const isOpen = open === id;
  return (
    <div className="acc">
      <button aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : id)}>
        <span className="t"><b>{title}</b><span className={error ? 'err' : ''}>{summary}</span></span>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" style={{ transform: isOpen ? 'rotate(180deg)' : undefined }}><path d="M4 6l4 4 4-4" /></svg>
      </button>
      {isOpen && <div className="acc-body">{children}</div>}
    </div>
  );
}

function GateView({ g, selected, onSelect, onRemove, onDragStart, onDragEnd }: { g: Placed; selected: boolean; onSelect: () => void; onRemove: () => void; onDragStart: (e: React.DragEvent) => void; onDragEnd: () => void }) {
  const def = gateDef(g.gate);
  const x0 = LEFT + g.col * COL_W, cx = COL_W / 2;
  const rowC = (q: number) => (q - g.q) * ROW_H + ROW_H / 2;
  const wires = occupied(g);
  const top = Math.min(...wires), h = wires.length * ROW_H;
  const common = { draggable: true, onDragStart, onDragEnd, onClick: (e: React.MouseEvent) => { e.stopPropagation(); onSelect(); }, title: def.tip + ' — drag to move, Delete to remove' };
  const x = <button className="x" aria-label={'Remove ' + def.label} onClick={(e) => { e.stopPropagation(); onRemove(); }}>×</button>;

  // symbol drawings for the classic two-qubit gates, a tile for the rest
  const symbol = (kind: 'dot' | 'plus' | 'swap', q: number) => kind === 'dot'
    ? <span key={kind + q} className="ctrl-dot" style={{ left: cx - 7, top: rowC(q) - 7 }} />
    : kind === 'plus' ? <span key={kind + q} className="oplus" style={{ left: cx - 15, top: rowC(q) - 15 }}>+</span>
      : <span key={kind + q} style={{ position: 'absolute', left: cx - 9, top: rowC(q) - 13, fontSize: 22, color: 'var(--g-two-solid)', lineHeight: 1 }}>×</span>;
  const symbols: Record<string, [string, number][]> = { CNOT: [['dot', g.q], ['plus', g.q + 1]], CNOT10: [['plus', g.q], ['dot', g.q + 1]], CZ: [['dot', g.q], ['dot', g.q + 1]], SWAP: [['swap', g.q], ['swap', g.q + 1]] };

  if (symbols[g.gate]) {
    return (
      <div {...common} className={'g' + (selected ? ' sel' : '')} style={{ left: x0, top: g.q * ROW_H, width: COL_W, height: h, background: 'transparent' }} aria-label={def.label + ' on q' + g.q + ' and q' + (g.q + 1)}>
        <span className="ctrl-line" style={{ left: cx - 1, top: ROW_H / 2, height: ROW_H }} />
        {symbols[g.gate].map(([k, q]) => symbol(k as any, q))}{x}
      </div>
    );
  }
  if (g.gate === 'CU') {
    const c = g.control!, t = g.target!;
    const name = (g.matrixName ?? 'U').replace('_gate', '');
    return (
      <div {...common} className={'g' + (selected ? ' sel' : '')} style={{ left: x0, top: top * ROW_H, width: COL_W, height: h, background: 'transparent' }} aria-label={`Controlled-${name}, control q${c}, target q${t}`}>
        <span className="ctrl-line" style={{ left: cx - 1, top: (Math.min(c, t) - top) * ROW_H + ROW_H / 2, height: Math.abs(t - c) * ROW_H }} />
        <span className="ctrl-dot" style={{ left: cx - 7, top: (c - top) * ROW_H + ROW_H / 2 - 7, background: 'var(--g-user-solid)' }} />
        <span className="g user" style={{ position: 'absolute', left: cx - TILE / 2, top: (t - top) * ROW_H + (ROW_H - TILE) / 2, width: TILE, height: TILE }}>{name}</span>{x}
      </div>
    );
  }
  const label = g.gate === 'CUSTOM' ? (g.matrixName ? g.matrixName.replace('_gate', '') : 'U') : def.label;
  return (
    <div {...common} className={'g ' + def.kind + (selected ? ' sel' : '')} aria-label={def.label + ' on q' + g.q}
      style={{ left: x0 + (COL_W - TILE) / 2, top: g.q * ROW_H + (ROW_H - TILE) / 2, width: g.span > 1 ? TILE + 8 : TILE, height: g.span * ROW_H - (ROW_H - TILE), fontSize: label.length > 5 ? 11 : 14 }}>
      {label}{x}
    </div>
  );
}

function GateDialog({ kind, nq, q, onCancel, onPlace }: { kind: 'CUSTOM' | 'CU'; nq: number; q: number; onCancel: () => void; onPlace: (p: Partial<Placed>) => string | null }) {
  const [mat, setMat] = useState('T_gate');
  const [json, setJson] = useState('');
  const [control, setControl] = useState(Math.min(q, nq - 1));
  const [target, setTarget] = useState(q + 1 < nq ? q + 1 : Math.max(0, q - 1));
  const [err, setErr] = useState<string | null>(null);
  const place = () => {
    let matrix: Matrix = KNOWN[mat], span = 1, matrixName: string | undefined = mat;
    if (mat === 'json') {
      try {
        const m = JSON.parse(json); const re: number[][] = m.re, im: number[][] = m.im ?? re.map((r) => r.map(() => 0));
        const n = Math.log2(re.length);
        if (!Number.isInteger(n) || re.some((r) => r.length !== re.length)) return setErr('The matrix must be square and 2ⁿ × 2ⁿ.');
        matrix = { re, im }; span = n; matrixName = undefined;
      } catch { return setErr('Write the matrix as {"re": [[…]], "im": [[…]]}.'); }
    }
    if (kind === 'CU') { if (control === target) return setErr('Control and target must be different qubits.'); setErr(onPlace({ gate: 'CU', q: Math.min(control, target), span: 1, control, target, matrix, matrixName })); }
    else setErr(onPlace({ gate: 'CUSTOM', q, span, matrix, matrixName }));
  };
  return (
    <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="dialog" role="dialog" aria-label={kind === 'CU' ? 'Controlled-U gate' : 'Custom gate'}>
        <h2>{kind === 'CU' ? 'Controlled-U' : 'Custom gate'}</h2>
        <label className="row">Matrix
          <select className="sel" value={mat} onChange={(e) => setMat(e.target.value)}>
            {Object.keys(KNOWN).map((k) => <option key={k} value={k}>{k.replace('_gate', '')}</option>)}
            {kind === 'CUSTOM' && <option value="json">Your own (JSON)</option>}
          </select>
        </label>
        {mat === 'json' && <textarea value={json} onChange={(e) => setJson(e.target.value)} placeholder='{"re": [[0, 1], [1, 0]], "im": [[0, 0], [0, 0]]}' />}
        {kind === 'CU' && (
          <>
            <label className="row">Control qubit<select className="sel" value={control} onChange={(e) => setControl(+e.target.value)}>{Array.from({ length: nq }, (_, i) => <option key={i} value={i}>q{i}</option>)}</select></label>
            <label className="row">Target qubit<select className="sel" value={target} onChange={(e) => setTarget(+e.target.value)}>{Array.from({ length: nq }, (_, i) => <option key={i} value={i}>q{i}</option>)}</select></label>
          </>
        )}
        {err && <div className="alert">{err}</div>}
        <div className="actions"><button className="pill-btn" onClick={onCancel}>Cancel</button><button className="run-btn" onClick={place}>Place gate</button></div>
      </div>
    </div>
  );
}

function fmtC(re: number, im: number) {
  const r = Math.abs(re) > 1e-3 ? re.toFixed(3) : '', i = Math.abs(im) > 1e-3 ? (im < 0 ? '−' : r ? '+' : '') + Math.abs(im).toFixed(3) + 'i' : '';
  return (r && i ? '(' + r + i + ')' : r || i || '0');
}
function formatResult(r: unknown): string {
  if (Array.isArray(r) && r.length === 2 && Array.isArray(r[0]) && Array.isArray(r[1])) return `${(r[0] as number[]).length} results · P(1) → ${(r[1] as number[])[(r[1] as number[]).length - 1]}`;
  if (Array.isArray(r)) return '[' + r.join(', ') + ']';
  return String(r);
}
