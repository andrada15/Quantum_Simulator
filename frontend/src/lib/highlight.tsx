// Small Python highlighter with Catppuccin Mocha colours (see --syn-* in index.css).
const TOKEN = /#[^\n]*|'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|\d+(?:\.\d+)?(?:e[+-]?\d+)?j?|[A-Za-z_][A-Za-z0-9_]*|\s+|[()[\]{},.:;]|[=+\-*/%<>!&|^~@]+|./g;
const KEYWORDS = new Set(['def', 'class', 'return', 'import', 'from', 'as', 'for', 'in', 'if', 'elif', 'else', 'while', 'and', 'or', 'not', 'is', 'True', 'False', 'None', 'with', 'try', 'except', 'finally', 'raise', 'lambda', 'pass', 'break', 'continue', 'yield', 'global', 'del', 'assert']);
const BUILTINS = new Set(['print', 'len', 'range', 'round', 'abs', 'list', 'dict', 'set', 'tuple', 'int', 'float', 'str', 'bool', 'enumerate', 'zip', 'map', 'sum', 'min', 'max', 'open', 'sorted', 'type', 'isinstance']);

export function highlight(code: string) {
  const toks = code.match(TOKEN) ?? [];
  const nextWord = (i: number) => { for (let j = i + 1; j < toks.length; j++) if (!/^\s+$/.test(toks[j])) return toks[j]; return ''; };
  return toks.map((t, i) => {
    let c = '';
    if (t[0] === '#') c = 'com';
    else if (t[0] === "'" || t[0] === '"') c = 'str';
    else if (/^\d/.test(t)) c = 'num';
    else if (KEYWORDS.has(t)) c = 'kw';
    else if (BUILTINS.has(t)) c = 'builtin';
    else if (/^[A-Za-z_]/.test(t)) c = nextWord(i) === '(' ? (/^[A-Z]/.test(t) ? 'cls' : 'fn') : /^[A-Z][a-z]/.test(t) ? 'cls' : '';
    else if (/^[()[\]{},.:;]$/.test(t)) c = 'punc';
    else if (/^[=+\-*/%<>!&|^~@]+$/.test(t)) c = 'op';
    return c ? <span key={i} className={'syn-' + c}>{t}</span> : t;
  });
}
