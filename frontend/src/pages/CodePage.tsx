import { useEffect, useRef, useState } from 'react';
import TopBar from '../components/TopBar';
import { API, EXAMPLES } from '../data/examples';
import { loadPython, runPython } from '../lib/python';

export default function CodePage() {
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [picked, setPicked] = useState(0);
  const [out, setOut] = useState<{ text: string; error: string | null } | null>(null);
  const [running, setRunning] = useState(false);
  const [panel, setPanel] = useState(true);
  const [side, setSide] = useState<'examples' | 'functions'>('functions');
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { loadPython().catch(() => {}); }, []);

  const run = async () => {
    setRunning(true); setOut(null);
    try { const r = await runPython(code); setOut({ text: r.out, error: r.error }); }
    catch (e: any) { setOut({ text: '', error: 'Python could not start: ' + (e?.message ?? e) }); }
    setRunning(false);
  };

  // Ctrl/Cmd + Enter runs; Tab inserts four spaces
  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    if (e.key === 'Tab') {
      e.preventDefault(); const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
      setCode(code.slice(0, s) + '    ' + code.slice(en)); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; });
    }
  };
  const lines = code.split('\n').length;

  return (
    <div className="app">
      <TopBar page="code" />
      <div className="body">
        <section className="editor-wrap" aria-label="Editor">
          <div className="editor-head">
            <span className="mono" style={{ fontSize: 13, color: '#3F4555' }}>main.py</span>
            <div className="spacer" />
            <button className="pill-btn" aria-expanded={panel} onClick={() => setPanel(!panel)}>Examples &amp; functions</button>
            <button className="run-btn" onClick={run} disabled={running} title="Ctrl + Enter">
              <svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><path d="M3 2l9 5-9 5z" /></svg>{running ? 'Running…' : 'Run'}
            </button>
          </div>
          <div className="editor" onClick={() => taRef.current?.focus()}>
            <div className="nums" aria-hidden="true">{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</div>
            <textarea ref={taRef} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={onKey} spellCheck={false} aria-label="Python code"
              style={{ height: lines * 23.8 + 28 }} />
          </div>
          <div className="output">
            <h2>Output {running && <span className="loading" style={{ fontWeight: 400 }}>Running… the first run starts Python and takes a few seconds.</span>}</h2>
            {out && out.text && <pre>{out.text}</pre>}
            {out && out.error && <pre className="err">{out.error}</pre>}
            {!out && !running && <pre style={{ color: 'var(--muted)' }}>Press Run (or Ctrl + Enter). State, NoiseModel, numpy as np and all gate functions are ready to use.</pre>}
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
                <button key={ex.title} className={'ex-btn' + (i === picked ? ' on' : '')} onClick={() => { setPicked(i); setCode(ex.code); setOut(null); }}>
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
