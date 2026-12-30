import { useState } from 'react';
import { REFERENCE, referenceHref, type Field, type Reference } from '../data/reference';
import { highlight } from '../lib/highlight';

function Fields({ title, items }: { title: string; items: Field[] }) {
  if (!items.length) return null;
  return (
    <section className="fields">
      <h2>{title}</h2>
      <dl>
        {items.map((f) => (
          <div key={f.name}>
            <dt><code>{f.name}</code>{f.type && <span> : {f.type}</span>}</dt>
            <dd>{f.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Signature({ item }: { item: Reference }) {
  const open = item.signature.indexOf('('), args = item.signature.slice(open + 1, -1);
  if (item.signature.length <= 80) return <pre className="codeblock signature">{highlight(item.signature)}</pre>;
  const parts: string[] = [];
  let depth = 0, start = 0;
  [...args].forEach((c, i) => {
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth--;
    if (c === ',' && depth === 0) { parts.push(args.slice(start, i).trim()); start = i + 1; }
  });
  parts.push(args.slice(start).trim());
  return <pre className="codeblock signature">{highlight(item.signature.slice(0, open + 1) + '\n' + parts.map((a) => '    ' + a).join(',\n') + '\n)')}</pre>;
}

export default function FunctionPage({ item }: { item: Reference }) {
  const [copied, setCopied] = useState(false);
  const lines = item.example.split('\n');
  const copy = () => {
    const code = lines.filter((l) => /^(>>>|\.\.\.) /.test(l)).map((l) => l.slice(4)).join('\n');
    navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  };
  return (
    <div>
      <div className="hint">{item.group}</div>
      <h1 className="function-name">{item.id}</h1>
      <Signature item={item} />
      <p>{item.summary}</p>
      {item.paras.map((p) => <p key={p}>{p}</p>)}
      <Fields title="Parameters" items={item.parameters} />
      <Fields title="Attributes" items={item.attributes} />
      <Fields title="Returns" items={item.returns} />
      <Fields title="Raises" items={item.raises} />
      <section className="fields">
        <div className="example-head"><h2>Example</h2><button className="pill-btn" onClick={copy}>{copied ? 'Copied' : 'Copy code'}</button></div>
        <pre className="codeblock example">
          {lines.map((line, i) => (/^(>>>|\.\.\.) /.test(line)
            ? <div key={i}><span className="prompt-mark">{line.slice(0, 4)}</span>{highlight(line.slice(4))}</div>
            : <div key={i} className="example-output">{line || ' '}</div>))}
        </pre>
      </section>
      <p className="related">
        Explained in <a href={referenceHref(item.topic)}>{item.topic}</a>.
        {item.related.length > 0 && <> See also {item.related.filter((id) => REFERENCE.some((r) => r.id === id)).map((id, i) => <span key={id}>{i ? ', ' : ''}<a href={referenceHref(id)}><code>{id}</code></a></span>)}.</>}
      </p>
    </div>
  );
}
