// Runs Python in the browser with Pyodide. The simulator (public/simulator.py) is loaded once;
// every Run or Debug gets a fresh copy of its namespace, and the Terminal keeps using the namespace
// of the last Run, so you can inspect its variables.

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

declare global {
  interface Window { loadPyodide?: (opts: { indexURL: string }) => Promise<any> }
}

// Helpers that run user code inside a given namespace (ns): a line-by-line recorder for the debugger
// and a single-line runner for the terminal. They live in the base namespace and are hidden from users.
const HELPERS = String.raw`
def __qs_debug(__src, __ns, __limit=4000):
    import sys, io, json, types
    import numpy as _np
    hidden = set(__ns.keys())
    events, buf, old = [], io.StringIO(), sys.stdout
    def short(v):
        if isinstance(v, (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type)): return None
        try:
            r = _np.array2string(_np.round(v, 3), separator=', ', threshold=16) if isinstance(v, _np.ndarray) else repr(v)
        except Exception:
            r = '<unprintable>'
        return r if len(r) <= 160 else r[:157] + '…'
    def snap(frame):
        top = frame.f_code.co_name == '<module>'
        out = {}
        for k, v in (frame.f_globals if top else frame.f_locals).items():
            if k.startswith('__') or (top and k in hidden): continue
            s = short(v)
            if s is not None: out[k] = s
        return out
    def tracer(frame, event, arg):
        if frame.f_code.co_filename != '<main.py>' or len(events) >= __limit: return None
        if event in ('line', 'return', 'exception'):
            events.append({'line': frame.f_lineno, 'event': event, 'func': frame.f_code.co_name, 'vars': snap(frame), 'out': len(buf.getvalue())})
        return tracer
    err = None
    try:
        code = compile(__src, '<main.py>', 'exec')
    except SyntaxError as e:
        return json.dumps({'events': [], 'output': '', 'error': {'line': e.lineno, 'msg': 'SyntaxError: ' + str(e.msg)}, 'truncated': False})
    sys.stdout = buf
    sys.settrace(tracer)
    try:
        exec(code, __ns)
    except Exception as e:
        tb, line = e.__traceback__, None
        while tb:
            if tb.tb_frame.f_code.co_filename == '<main.py>': line = tb.tb_lineno
            tb = tb.tb_next
        err = {'line': line, 'msg': type(e).__name__ + ': ' + str(e)}
    finally:
        sys.settrace(None)
        sys.stdout = old
    return json.dumps({'events': events, 'output': buf.getvalue(), 'error': err, 'truncated': len(events) >= __limit})

def __qs_term(__line, __ns):
    import sys, io
    buf, old = io.StringIO(), sys.stdout
    sys.stdout = buf
    try:
        try:
            code = compile(__line, '<terminal>', 'eval')
        except SyntaxError:
            exec(compile(__line, '<terminal>', 'exec'), __ns)
        else:
            r = eval(code, __ns)
            if r is not None: print(repr(r))
    except Exception as e:
        print(type(e).__name__ + ': ' + str(e))
    finally:
        sys.stdout = old
    return buf.getvalue()
`;

let ready: Promise<{ py: any; base: any }> | null = null;
let termNs: any = null;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src; el.onload = () => resolve(); el.onerror = () => reject(new Error('Could not load ' + src));
    document.head.appendChild(el);
  });
}

export function loadPython() {
  if (!ready) {
    ready = (async () => {
      if (!window.loadPyodide) await loadScript(PYODIDE_URL + 'pyodide.js');
      const py = await window.loadPyodide!({ indexURL: PYODIDE_URL });
      await py.loadPackage('numpy');
      const src = await (await fetch(import.meta.env.BASE_URL + 'simulator.py')).text();
      const base = py.globals.get('dict')();
      py.runPython(src, { globals: base });
      py.runPython(HELPERS, { globals: base });
      return { py, base };
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

function keepForTerminal(ns: any) { termNs?.destroy?.(); termNs = ns; }

export interface RunResult { out: string; error: string | null }

/** Runs code; its variables stay available to the terminal. */
export async function runPython(code: string, opts: { keep?: boolean } = {}): Promise<RunResult> {
  const { py, base } = await loadPython();
  const lines: string[] = [];
  py.setStdout({ batched: (s: string) => lines.push(s) });
  py.setStderr({ batched: (s: string) => lines.push(s) });
  const ns = base.copy();
  try {
    await py.runPythonAsync(code, { globals: ns });
    return { out: lines.join('\n'), error: null };
  } catch (e: any) {
    const tb = String(e?.message ?? e).split('\n').filter((l) => l.trim());
    const at = tb.filter((l) => l.includes('File "<exec>"')).pop();
    return { out: lines.join('\n'), error: (at ? at.trim().replace('<exec>', 'main.py') + '\n' : '') + (tb[tb.length - 1] ?? String(e)) };
  } finally {
    if (opts.keep) keepForTerminal(ns); else ns.destroy?.();
  }
}

export async function evalPython<T>(code: string): Promise<T> {
  const { py, base } = await loadPython();
  await new Promise((r) => setTimeout(r, 20));
  const ns = base.copy();
  try { return JSON.parse(py.runPython(code, { globals: ns })); }
  catch (e: any) { throw new Error(String(e?.message ?? e).trim().split('\n').pop()); }
  finally { ns.destroy?.(); }
}

export interface DebugEvent { line: number; event: 'line' | 'return' | 'exception'; func: string; vars: Record<string, string>; out: number }
export interface DebugResult { events: DebugEvent[]; output: string; error: { line: number | null; msg: string } | null; truncated: boolean }

/** Runs the code while recording every line it executes, with the variables at that moment. */
export async function debugPython(code: string): Promise<DebugResult> {
  const { base } = await loadPython();
  const ns = base.copy();
  const json = base.get('__qs_debug')(code, ns) as string;
  keepForTerminal(ns);
  return JSON.parse(json);
}

/** Runs one terminal line in the namespace of the last Run or Debug. */
export async function runTerminal(line: string): Promise<string> {
  const { base } = await loadPython();
  if (!termNs) termNs = base.copy();
  return base.get('__qs_term')(line, termNs) as string;
}

export function resetTerminal() { keepForTerminal(null); }
