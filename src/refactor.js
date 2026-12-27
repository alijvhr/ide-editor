/* Contract: rename support: the identifier at a position and its usages outside strings and comments; locals stay within their function. */
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { languageFor, loadLanguage } from './languages.js';

const parsed = (state) => ensureSyntaxTree(state, state.doc.length, 1000) ?? syntaxTree(state);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** { from, to, name } around `pos`; a PHP variable keeps its `$`. */
export const identifierAt = (state, pos) => {
    const line = state.doc.lineAt(pos);
    for (const match of line.text.matchAll(/\$*[A-Za-z_\u0080-￿][\w$\u0080-￿]*/g)) {
        const from = line.from + match.index;
        if (from <= pos && pos <= from + match[0].length) return { from, to: from + match[0].length, name: match[0] };
    }
    return null;
};

/** Whole-word occurrences of `name` in [from, to], skipping strings and comments of the syntax tree. */
export const findUsages = (state, name, from = 0, to = state.doc.length) => {
    const tree = parsed(state);
    const pattern = new RegExp(`(?<![\\w${name.startsWith('$') ? '' : '$'}\\u0080-\\uFFFF])${escape(name)}(?![\\w$\\u0080-\\uFFFF])`, 'g');
    const out = [];
    for (const match of state.sliceDoc(from, to).matchAll(pattern)) {
        const at = from + match.index;
        if (!/string|comment/i.test(tree.resolveInner(at, 1).name)) out.push({ from: at, to: at + name.length });
    }
    return out;
};

const functionNode = /^(?:Function|Method|Constructor|Arrow|Lambda|Closure|Anonymous)\w*(?:Declaration|Definition|Expression|Function|Item|Decl|Literal)$/;
const member = (state, from) => /(?:(?<!\.\.)\.|->|::)$/.test(state.sliceDoc(Math.max(0, from - 3), from));

/** True when the function `node` declares `name` as a parameter or local. */
const declares = (state, node, name, languageId) => {
    const text = state.sliceDoc(node.from, node.to);
    const word = escape(name);
    if (/^(javascript|typescript|html)$/.test(languageId)) {
        return findUsages(state, name, node.from, node.to).some(({ from }) => {
            const found = parsed(state).resolveInner(from, 1);
            // A function's own name is its direct child and belongs to the outer scope.
            return found.name === 'VariableDefinition' && !(found.parent.from === node.from && found.parent.to === node.to);
        });
    }
    if (languageId === 'php') return name.startsWith('$') && name !== '$this' && !/^\$(_[A-Z]+|GLOBALS)$/.test(name) && !new RegExp(`\\bglobal\\b[^;]*${word}(?!\\w)`).test(text);
    const header = /\(([^)]*)\)/.exec(text)?.[1] ?? '';
    if (new RegExp(`(?<![\\w.])${word}(?!\\w)`).test(header)) return true;
    if (languageId === 'python') return !new RegExp(`\\bglobal\\s[^\\n]*\\b${word}\\b`).test(text) && new RegExp(`(?:^|\\n)\\s*${word}\\s*(?::[^=\\n]+)?=(?!=)|\\bfor\\s+${word}\\b|\\bas\\s+${word}\\b`).test(text);
    return new RegExp(`(?<!\\b(?:return|new|throw|else|case)\\s)(?:\\blet\\s+(?:mut\\s+)?|\\b(?:var|val|auto)\\s+|[\\w>\\]*&]\\s+[*&]?)${word}\\s*(?:=(?!=)|;|:)|(?<![\\w.])${word}\\s*(?:,\\s*\\w+\\s*)?:=`).test(text);
};

/** { name, from, local, ranges } for a rename started at `pos`, or null. */
export const renameTarget = (state, pos, languageId) => {
    const word = identifierAt(state, pos);
    if (!word) return null;
    const { name, from } = word;
    const scopes = [];
    for (let node = parsed(state).resolveInner(from, 1); node; node = node.parent) if (functionNode.test(node.name)) scopes.push(node);
    // PHP closures share variables through `use`, so the outermost function is the scope.
    if (languageId === 'php') scopes.reverse();
    const scope = member(state, from) ? null : scopes.find((node) => declares(state, node, name, languageId));
    if (!scope) return { name, from, local: false, ranges: findUsages(state, name) };
    const shadows = [];
    if (languageId !== 'php') {
        parsed(state).iterate({ from: scope.from, to: scope.to, enter: ({ node }) => {
            if (node.from > scope.from && node.to <= scope.to && functionNode.test(node.name) && declares(state, node, name, languageId)) shadows.push([node.from, node.to]);
        } });
    }
    const ranges = findUsages(state, name, scope.from, scope.to)
        .filter((range) => !member(state, range.from) && !shadows.some(([a, b]) => range.from >= a && range.to <= b))
        .filter((range) => parsed(state).resolveInner(range.from, 1).name !== 'PropertyDefinition');
    return { name, from, local: true, ranges };
};

/** Usages in the text of another file, parsed with that file's language. */
export const usagesInText = async (text, path, name) => {
    const state = EditorState.create({ doc: text, extensions: await loadLanguage(languageFor(path)) });
    return findUsages(state, name).map(({ from, to }) => {
        const line = state.doc.lineAt(from);
        return { line: line.number, col: from - line.from + 1, length: to - from, text: line.text };
    });
};

/** Replaces [{ line, col, length }] in raw file text, keeping its line endings. */
export const replaceInText = (text, edits, insert) => {
    const lines = text.split('\n');
    for (const { line, col, length } of [...edits].sort((a, b) => b.line - a.line || b.col - a.col)) {
        const row = lines[line - 1];
        lines[line - 1] = row.slice(0, col - 1) + insert + row.slice(col - 1 + length);
    }
    return lines.join('\n');
};
