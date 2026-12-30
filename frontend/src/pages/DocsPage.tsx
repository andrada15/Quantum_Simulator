import { useEffect, useMemo, useRef, useState } from 'react';
import FunctionPage from '../components/FunctionPage';
import TopBar from '../components/TopBar';
import { DOCS, DOC_SECTIONS } from '../data/docs';
import { REFERENCE, REFERENCE_GROUPS, referenceHref, shortSignature } from '../data/reference';
import { highlight } from '../lib/highlight';

export default function DocsPage({ topic }: { topic: string }) {
  const [query, setQuery] = useState('');
  const item = REFERENCE.find((r) => r.id === topic);
  const [side, setSide] = useState<'guide' | 'functions'>(item ? 'functions' : 'guide');
  const current = DOCS.find((d) => d.name === topic) ?? DOCS[0];
  const functions = REFERENCE.filter((r) => r.topic === current.name);
  const article = useRef<HTMLElement>(null);

  useEffect(() => { article.current?.scrollTo(0, 0); setSide(REFERENCE.some((r) => r.id === topic) ? 'functions' : 'guide'); }, [topic]);
  useEffect(() => { document.querySelector('.doc-side [aria-current="page"]')?.scrollIntoView({ block: 'nearest' }); }, [topic, side]);

  const words = query.trim().toLowerCase();
  const topics = useMemo(() => DOCS.filter((d) => !words || (d.name + ' ' + d.paras.join(' ') + ' ' + d.code).toLowerCase().includes(words)), [words]);
  const found = useMemo(() => REFERENCE.filter((r) => !words || (r.id + ' ' + r.summary + ' ' + r.parameters.map((p) => p.name).join(' ')).toLowerCase().includes(words)), [words]);
  const groups = side === 'guide'
    ? DOC_SECTIONS.map((s) => ({ title: s, links: topics.filter((d) => d.section === s).map((d) => d.name) }))
    : REFERENCE_GROUPS.map((g) => ({ title: g, links: found.filter((r) => r.group === g).map((r) => r.id) }));

  return (
    <div className="app">
      <TopBar page="docs" />
      <div className="body">
        <aside className="doc-side" aria-label="Topics">
          <div className="doc-head">
            <input type="search" aria-label="Search the docs" placeholder={side === 'guide' ? 'Search: purity, Bell, T1…' : 'Search a function…'} value={query} onChange={(e) => setQuery(e.target.value)} />
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={side === 'guide'} onClick={() => setSide('guide')}>Guide{words && ` (${topics.length})`}</button>
              <button role="tab" aria-selected={side === 'functions'} onClick={() => setSide('functions')}>Functions{words && ` (${found.length})`}</button>
            </div>
          </div>
          {groups.filter((g) => g.links.length).map((g) => (
            <div key={g.title} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <div className="group-title" style={{ padding: '0 10px 4px' }}>{g.title}</div>
              {g.links.map((name) => (
                <a key={name} className={'doc-topic' + (side === 'functions' ? ' function' : '')} href={referenceHref(name)} aria-current={name === (item?.id ?? current.name) ? 'page' : undefined}
                  style={{ color: 'var(--ink)', textDecoration: 'none' }}>{name}</a>
              ))}
            </div>
          ))}
          {!(side === 'guide' ? topics : found).length && <div className="hint">Nothing matches “{query}”.</div>}
        </aside>
        <article className="article" ref={article}>
          {item ? <FunctionPage key={item.id} item={item} /> : (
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
              {functions.length > 0 && (
                <div>
                  <div className="group-title" style={{ marginBottom: 8 }}>Functions</div>
                  <dl className="doc-functions">{functions.map((r) => <div key={r.id}><dt><a href={referenceHref(r.id)}><code>{shortSignature(r)}</code></a></dt><dd>{r.summary}</dd></div>)}</dl>
                </div>
              )}
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
