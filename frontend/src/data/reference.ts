import text from './reference.txt?raw';

export interface Field { name: string; type: string; text: string }
export interface Reference {
  id: string; group: string; topic: string; signature: string; summary: string; paras: string[];
  parameters: Field[]; returns: Field[]; raises: Field[]; attributes: Field[]; example: string; related: string[];
}

const SECTIONS = ['Parameters', 'Attributes', 'Returns', 'Raises', 'Examples', 'See Also'];

function fields(lines: string[]): Field[] {
  const found: Field[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    if (line.startsWith('    ')) { const last = found[found.length - 1]; last.text = (last.text + ' ' + line.trim()).trim(); }
    else { const [name, ...type] = line.split(' : '); found.push({ name, type: type.join(' : '), text: '' }); }
  }
  return found;
}

function parse(group: string, block: string): Reference {
  const [head, signature, ...lines] = block.split('\n');
  const [id, topic] = head.split(' | ');
  const parts: Record<string, string[]> = { intro: [] };
  let current = 'intro';
  lines.forEach((line, i) => {
    if (SECTIONS.includes(line) && /^-+$/.test(lines[i + 1] ?? '')) { current = line; parts[current] = []; }
    else if (!(SECTIONS.includes(lines[i - 1]) && /^-+$/.test(line))) parts[current].push(line);
  });
  const [summary, ...paras] = parts.intro.map((l) => l.trim()).filter(Boolean);
  return {
    id, group, topic, signature, summary, paras,
    parameters: fields(parts.Parameters ?? []), attributes: fields(parts.Attributes ?? []), returns: fields(parts.Returns ?? []), raises: fields(parts.Raises ?? []),
    example: (parts.Examples ?? []).join('\n').trim().replace(/<BLANKLINE>/g, ''),
    related: (parts['See Also'] ?? []).join(' ').split(',').map((r) => r.trim()).filter(Boolean),
  };
}

export const REFERENCE: Reference[] = text.split(/^=== /m).slice(1).flatMap((section) => {
  const [group, ...rest] = section.split('\n');
  return rest.join('\n').split(/^@ /m).slice(1).map((block) => parse(group, block.trimEnd()));
});
export const REFERENCE_GROUPS = [...new Set(REFERENCE.map((r) => r.group))];
export const referenceHref = (id: string) => '#docs/' + encodeURIComponent(id);
export const shortSignature = (r: Reference) => {
  if (r.signature.length <= 90) return r.signature;
  return r.signature.slice(0, r.signature.indexOf('(')) + '(' + r.parameters.slice(0, 3).map((p) => p.name).join(', ') + ', …)';
};
