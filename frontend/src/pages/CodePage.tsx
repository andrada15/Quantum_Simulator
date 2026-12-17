import { useCallback, useEffect, useRef, useState } from 'react';
import TopBar from '../components/TopBar';
import { useAuth } from '../components/Account';
import { API, EXAMPLES } from '../data/examples';
import { api, type FileInfo } from '../lib/api';
import { debugPython, loadPython, runPython, runTerminal, type DebugResult } from '../lib/python';
import { useDismiss } from '../lib/useDismiss';
import { highlight } from '../lib/highlight';

const LINE_H = 24;   // must match .editor line-height
type Tab = 'output' | 'terminal' | 'debugger';

export default function CodePage() {
  const { user, openSignIn } = useAuth();
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [fileName, setFileName] = useState('main.py');
  const [picked, setPicked] = useState(0);
  const [out, setOut] = useState<{ text: string; error: string | null } | null>(null);
  const [running, setRunning] = useState(false);
  const [panel, setPanel] = useState(true);
  const [side, setSide] = useState<'examples' | 'functions'>('functions');
  const [tab, setTab] = useState<Tab>('output');
  const [note, setNote] = useState<string | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  // debugger: the run is recorded line by line, then you move through it
  const [breaks, setBreaks] = useState<Set<number>>(new Set());
  const [dbg, setDbg] = useState<DebugResult | null>(null);
  const [step, setStep] = useState(0);

  // terminal
  const [term, setTerm] = useState<{ kind: 'in' | 'out'; text: string }[]>([]);
  const [termLine, setTermLine] = useState('');
  const [hist, setHist] = useState<string[]>([]);
  const [histPos, setHistPos] = useState(-1);
  const termEnd = useRef<HTMLDivElement>(null);

  useEffect(() => { loadPython().catch(() => {}); }, []);
  useEffect(() => { termEnd.current?.scrollIntoView({ block: 'nearest' }); }, [term]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4000); return () => clearTimeout(t); }, [note]);

  const run = async () => {
    setDbg(null); setRunning(true); setOut(null); setTab('output');
    try { const r = await runPython(code, { keep: true }); setOut({ text: r.out, error: r.error }); }
    catch (e: any) { setOut({ text: '', error: 'Python could not start: ' + (e?.message ?? e) }); }
    setRunning(false);
  };

  const debug = async () => {
    setRunning(true); setTab('debugger'); setOut(null);
    try {
      const r = await debugPython(code); setDbg(r);
      const first = r.events.findIndex((e) => breaks.has(e.line));
      setStep(first >= 0 ? first : 0);
    } catch (e: any) { setOut({ text: '', error: 'Python could not start: ' + (e?.message ?? e) }); setTab('output'); }
    setRunning(false);
  };
  const ev = dbg?.events[step];
  const last = dbg ? dbg.events.length - 1 : 0;
  const cont = () => { if (!dbg) return; const i = dbg.events.findIndex((e, k) => k > step && breaks.has(e.line)); setStep(i >= 0 ? i : last); };
  const stopDebug = () => setDbg(null);

  const toggleBreak = (n: number) => setBreaks((b) => { const c = new Set(b); c.has(n) ? c.delete(n) : c.add(n); return c; });

  // ----- terminal -----
  const sendTerm = async () => {
    const line = termLine; if (!line.trim()) return;
    setTerm((t) => [...t, { kind: 'in', text: line }]); setTermLine(''); setHist((h) => [...h, line]); setHistPos(-1);
    try { const r = await runTerminal(line); if (r) setTerm((t) => [...t, { kind: 'out', text: r.replace(/\n$/, '') }]); }
    catch (e: any) { setTerm((t) => [...t, { kind: 'out', text: 'Python could not start: ' + (e?.message ?? e) }]); }
  };
  const termKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); sendTerm(); }
    if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); const p = histPos < 0 ? hist.length - 1 : Math.max(0, histPos - 1); setHistPos(p); setTermLine(hist[p]); }
    if (e.key === 'ArrowDown' && histPos >= 0) { e.preventDefault(); const p = histPos + 1; if (p >= hist.length) { setHistPos(-1); setTermLine(''); } else { setHistPos(p); setTermLine(hist[p]); } }
  };

  // ----- files: open from the computer, download, save to the account -----
  const fileRef = useRef<HTMLInputElement>(null);
  const openLocal = async (f: File) => {
    if (f.size > 1_000_000) { setNote('That file is larger than 1 MB.'); return; }
    setCode(await f.text()); setFileName(f.name.replace(/[^A-Za-z0-9_. -]/g, '_')); setDbg(null); setOut(null); setNote('Opened ' + f.name + ' from your computer.');
  };
  const download = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code], { type: 'text/x-python' }));
    a.download = fileName || 'main.py'; a.click(); URL.revokeObjectURL(a.href);
  };
  const save = async () => {
    if (!user) { openSignIn('Sign in to save this code to your account. You can also download it without an account.'); return; }
    try { await api.saveFile(fileName, code); setNote('Saved ' + fileName + ' to your account.'); refreshFiles(); }
    catch (e: any) { setNote(e.message); }
  };

  const [filesOpen, setFilesOpen] = useState(false);
  const [files, setFiles] = useState<FileInfo[] | null>(null);
  const closeFiles = useCallback(() => setFilesOpen(false), []);
  const filesRef = useDismiss(filesOpen, closeFiles);
  const refreshFiles = () => { if (user) api.files().then(setFiles, (e) => setNote(e.message)); };
  useEffect(() => { if (user) refreshFiles(); else setFiles(null); }, [user]);
  const openRemote = async (name: string) => {
    try { const f = await api.readFile(name); setCode(f.content); setFileName(f.name); setDbg(null); setOut(null); setFilesOpen(false); setNote('Opened ' + name + '.'); }
    catch (e: any) { setNote(e.message); }
  };
  const removeRemote = async (name: string) => { try { await api.deleteFile(name); refreshFiles(); } catch (e: any) { setNote(e.message); } };

  // ----- editor keys: Ctrl/Cmd + Enter runs, F5 debugs, F10 steps, Tab indents -----
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
    if (e.key === 'Tab') {
      e.preventDefault(); const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
      setCode(code.slice(0, s) + '    ' + code.slice(en)); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; });
    }
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (window.location.hash !== '#code') return;
      if (e.key === 'F5') { e.preventDefault(); debug(); }
      if (e.key === 'F10' && dbg) { e.preventDefault(); setStep((s) => Math.min(s + 1, last)); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });

  const lines = code.split('\n').length;
  const errLine = dbg?.error && step === last ? dbg.error.line : null;

  return (
    <div className="app">
      <TopBar page="code" label={false} />
      <div className="body">
        <section className="editor-wrap" aria-label="Editor">
          <div className="editor-head">
            <input className="file-name" value={fileName} onChange={(e) => setFileName(e.target.value)} aria-label="File name" spellCheck={false} />
            <button className="pill-btn" onClick={() => fileRef.current?.click()} title="Open a .py file from your computer">Open…</button>
            <input ref={fileRef} type="file" accept=".py,.txt,text/x-python,text/plain" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) openLocal(f); e.target.value = ''; }} />
            <button className="pill-btn" onClick={save} title="Save to your account (Ctrl + S)">Save</button>
            <button className="pill-btn" onClick={download} title="Download to your computer">Download</button>
            {user && (
              <div className="pop-wrap" ref={filesRef}>
                <button className="pill-btn" aria-expanded={filesOpen} onClick={() => { setFilesOpen(!filesOpen); refreshFiles(); }}>My files</button>
                {filesOpen && (
                  <div className="popover" role="menu" style={{ width: 300 }}>
                    {!files?.length && <div className="hint" style={{ padding: 10 }}>No saved files yet. Press Save to keep this one.</div>}
                    {files?.map((f) => (
                      <div key={f.name} className="pop-row">
                        <button onClick={() => openRemote(f.name)}><span className="two-line"><b className="mono" style={{ fontSize: 13 }}>{f.name}</b><span>{new Date(f.updated_at).toLocaleString()}</span></span></button>
                        <button className="info" aria-label={'Delete ' + f.name} title="Delete" onClick={() => removeRemote(f.name)} style={{ fontStyle: 'normal', fontFamily: 'inherit' }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {note && <span className="hint" role="status">{note}</span>}
            <div className="spacer" />
            <button className="pill-btn" aria-expanded={panel} onClick={() => setPanel(!panel)}>Examples &amp; functions</button>
            <button className="pill-btn" onClick={debug} disabled={running} title="Debug (F5): run line by line">Debug</button>
            <button className="run-btn" onClick={run} disabled={running} title="Ctrl + Enter">
              <svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M3 2l9 5-9 5z" /></svg>{running ? 'Running…' : 'Run'}
            </button>
          </div>

          <div className="editor" onClick={() => taRef.current?.focus()}>
            <div className="gutter" aria-label="Line numbers; click one to set a breakpoint">
              {Array.from({ length: lines }, (_, i) => i + 1).map((n) => (
                <button key={n} className={'ln' + (breaks.has(n) ? ' bp' : '') + (ev?.line === n ? ' cur' : '')} onClick={(e) => { e.stopPropagation(); toggleBreak(n); }}
                  aria-label={(breaks.has(n) ? 'Remove breakpoint at line ' : 'Set breakpoint at line ') + n}>{n}</button>
              ))}
            </div>
            <div className="code-area" style={{ height: lines * LINE_H + 28 }}>
              {ev && <div className="line-hl" style={{ top: 14 + (ev.line - 1) * LINE_H }} />}
              {errLine && <div className="line-hl err" style={{ top: 14 + (errLine - 1) * LINE_H }} />}
              <pre className="hl" aria-hidden="true">{highlight(code)}{'\n'}</pre>
              <textarea ref={taRef} value={code} onChange={(e) => { setCode(e.target.value); if (dbg) setDbg(null); }} onKeyDown={onKey} spellCheck={false}
                aria-label="Python code" readOnly={!!dbg} />
            </div>
          </div>

          <div className="dock">
            <div className="dock-tabs" role="tablist">
              {(['output', 'terminal', 'debugger'] as Tab[]).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>
              ))}
              {running && <span className="hint">Working… the first run starts Python and takes a few seconds.</span>}
            </div>

            {tab === 'output' && (
              <div className="dock-body">
                {out?.text && <pre>{out.text}</pre>}
                {out?.error && <pre className="err">{out.error}</pre>}
                {!out && !running && <pre className="hint">Press Run (Ctrl + Enter) or Debug (F5). State, NoiseModel, numpy as np and all gate functions are ready to use.</pre>}
              </div>
            )}

            {tab === 'terminal' && (
              <div className="dock-body terminal" onClick={() => document.getElementById('qs-term')?.focus()}>
                <div className="hint" style={{ padding: '0 0 6px' }}>Python terminal. Variables from your last Run or Debug are here, e.g. type <code>s.state</code>.</div>
                {term.map((l, i) => <pre key={i} className={l.kind}>{l.kind === 'in' ? <><span className="syn-cls">{'>>> '}</span>{highlight(l.text)}</> : l.text}</pre>)}
                <div className="prompt" ref={termEnd}>
                  <span>&gt;&gt;&gt;</span>
                  <input id="qs-term" value={termLine} onChange={(e) => setTermLine(e.target.value)} onKeyDown={termKey} spellCheck={false} autoComplete="off" aria-label="Terminal input" />
                </div>
              </div>
            )}

            {tab === 'debugger' && (
              <div className="dock-body debugger">
                {!dbg && <pre className="hint">Click a line number to set a breakpoint, then press Debug (F5). The run is recorded line by line; step through it and watch the variables change.</pre>}
                {dbg && (
                  <>
                    <div className="dbg-bar">
                      <button className="pill-btn" onClick={() => setStep(0)} disabled={step === 0} title="Back to the start">⏮</button>
                      <button className="pill-btn" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0} title="Step back">◀ Back</button>
                      <button className="pill-btn" onClick={() => setStep((s) => Math.min(last, s + 1))} disabled={step >= last} title="Step (F10)">Step ▶</button>
                      <button className="pill-btn" onClick={cont} disabled={step >= last} title="Continue to the next breakpoint">Continue ⏭</button>
                      <button className="pill-btn" onClick={stopDebug} title="Stop debugging">Stop</button>
                      <span className="hint">{dbg.events.length ? `Step ${step + 1} of ${dbg.events.length} · line ${ev?.line} · in ${ev?.func === '<module>' ? 'main' : ev?.func + '()'}` : 'Nothing ran.'}{dbg.truncated ? ' · recording stopped at 4000 steps' : ''}</span>
                    </div>
                    <div className="dbg-cols">
                      <div>
                        <div className="group-title">Variables</div>
                        <table className="vars"><tbody>
                          {ev && Object.entries(ev.vars).map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
                          {ev && !Object.keys(ev.vars).length && <tr><td className="hint">No variables yet.</td></tr>}
                        </tbody></table>
                      </div>
                      <div>
                        <div className="group-title">Output so far</div>
                        <pre>{dbg.output.slice(0, ev?.out ?? dbg.output.length)}</pre>
                        {dbg.error && step === last && <pre className="err">{dbg.error.msg}{dbg.error.line ? ` (line ${dbg.error.line})` : ''}</pre>}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {panel && (
          <aside className="sidepanel" aria-label="Examples and functions">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderBottom: '1px solid var(--line)' }}>
              <div className="seg" role="tablist" style={{ flex: 1 }}>
                <button role="tab" aria-selected={side === 'examples'} onClick={() => setSide('examples')}>Examples</button>
                <button role="tab" aria-selected={side === 'functions'} onClick={() => setSide('functions')}>Functions</button>
              </div>
              <button className="round-btn" aria-label="Close panel" onClick={() => setPanel(false)} style={{ border: 0, background: 'transparent' }}>×</button>
            </div>
            <div style={{ overflow: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: side === 'examples' ? 2 : 14 }}>
              {side === 'examples' && EXAMPLES.map((ex, i) => (
                <button key={ex.title} className={'ex-btn' + (i === picked ? ' on' : '')} onClick={() => { setPicked(i); setCode(ex.code); setOut(null); setDbg(null); }}>
                  <b>{ex.title}</b><span>{ex.sub}</span>
                </button>
              ))}
              {side === 'functions' && (
                <>
                  {API.map((g) => (
                    <div key={g.title} className="api" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div className="group-title">{g.title}</div>
                      {g.items.map(([sig, what]) => <div key={sig}><code>{sig}</code><span>{what}</span></div>)}
                    </div>
                  ))}
                  <a href="#docs" style={{ fontSize: 13 }}>Full explanations in Docs</a>
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
