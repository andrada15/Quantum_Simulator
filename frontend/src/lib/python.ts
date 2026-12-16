// Runs Python in the browser with Pyodide. The simulator (public/simulator.py) is loaded once;
// every run gets a fresh copy of its namespace, so runs don't leak variables into each other.

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

declare global {
  interface Window { loadPyodide?: (opts: { indexURL: string }) => Promise<any> }
}

let ready: Promise<{ py: any; base: any }> | null = null;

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
      return { py, base };
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

export interface RunResult { out: string; error: string | null }

export async function runPython(code: string): Promise<RunResult> {
  const { py, base } = await loadPython();
  const lines: string[] = [];
  py.setStdout({ batched: (s: string) => lines.push(s) });
  py.setStderr({ batched: (s: string) => lines.push(s) });
  const ns = base.copy();
  try {
    await py.runPythonAsync(code, { globals: ns });
    return { out: lines.join('\n'), error: null };
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    // keep the useful end of the traceback: the line in the user's code and the error itself
    const tb = msg.split('\n').filter((l) => l.trim());
    const fileLines = tb.filter((l) => l.includes('File "<exec>"'));
    const last = tb[tb.length - 1] ?? msg;
    return { out: lines.join('\n'), error: (fileLines.length ? fileLines[fileLines.length - 1].trim() + '\n' : '') + last };
  } finally {
    ns.destroy?.();
  }
}

export function writeFile(path: string, text: string) {
  return loadPython().then(({ py }) => py.FS.writeFile(path, text));
}
