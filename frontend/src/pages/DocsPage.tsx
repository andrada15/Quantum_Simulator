import { useMemo, useState } from 'react';
import TopBar from '../components/TopBar';
import { DOCS, DOC_SECTIONS } from '../data/docs';
import { highlight } from '../lib/highlight';

export default function DocsPage({ topic }: { topic: string }) {
  const [query, setQuery] = useState('');
  const current = DOCS.find((d) => d.name === topic) ?? DOCS[0];
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? DOCS.filter((d) => (d.name + ' ' + d.paras.join(' ') + ' ' + d.code).toLowerCase().includes(q)) : DOCS;
  }, [query]);

  return (
    <div className="app">
      <TopBar page="docs" label={false} />
      <div className="body">
        <aside className="doc-side" aria-label="Topics">
          <input type="search" aria-label="Search the docs" placeholder="Search: purity, Bell, T1…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {DOC_SECTIONS.map((s) => {
            const items = shown.filter((d) => d.section === s);
            if (!items.length) return null;
            return (
              <div key={s} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <div className="group-title" style={{ padding: '0 10px 4px' }}>{s}</div>
                {items.map((d) => (
                  <a key={d.name} className="doc-topic" href={'#docs/' + encodeURIComponent(d.name)} aria-current={d.name === current.name ? 'page' : undefined}
                    style={{ color: 'var(--ink)', textDecoration: 'none' }}>{d.name}</a>
                ))}
              </div>
            );
          })}
          {!shown.length && <div className="hint">Nothing matches “{query}”.</div>}
        </aside>
        <article className="article">
          <div>
            <div className="hint">{current.section}</div>
            <h1>{current.name}</h1>
            {current.paras.map((p) => <p key={p}>{p}</p>)}
            {current.formula && <div className="formula">{current.formula}</div>}
            {current.works && <p style={{ fontSize: 14 }}><strong>Works with:</strong> {current.works}</p>}
            <div>
              <div className="group-title" style={{ marginBottom: 8 }}>In code</div>
              <pre className="codeblock">{highlight(current.code)}</pre>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <a className="run-btn" href="#circuit" style={{ textDecoration: 'none' }}>Use it in the circuit builder</a>
              <a className="pill-btn" href="#code" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', height: 34, color: 'var(--ink)' }}>Try it in code</a>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
