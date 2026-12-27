/* Contract: pure code path at a position: namespace › class › function › variable, from definition lines and their blocks in the syntax tree. */
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { findUsages, identifierAt, renameTarget } from './refactor.js';
import { bracketPairs } from './select.js';
import { parseSymbols } from './symbols.js';

const cache = new WeakMap();

/** Every definition with the range it covers and its enclosing definition. */
const outline = (state, languageId) => {
    const hit = cache.get(state.doc);
    if (hit?.languageId === languageId) return hit.list;
    const { doc } = state;
    const tree = ensureSyntaxTree(state, doc.length, 200) ?? syntaxTree(state);
    const list = parseSymbols(state.sliceDoc(0, doc.length).replace(/\r/g, ''), languageId).filter((symbol) => symbol.kind !== 'const')
        .map((symbol) => ({ ...symbol, start: doc.line(symbol.line).from, from: doc.line(symbol.line).from + symbol.col - 1 }));
    const braces = /^(python|ruby)$/.test(languageId) ? [] : bracketPairs(state, tree).filter(([start]) => state.sliceDoc(start, start + 1) === '{').sort((a, b) => a[0] - b[0]);
    let next = 0;
    list.forEach((symbol, index) => {
        const line = doc.line(symbol.line);
        symbol.end = line.to;
        if (/^(python|ruby)$/.test(languageId)) {
            const indent = (text) => text.length - text.trimStart().length;
            for (let number = symbol.line + 1; number <= doc.lines; number++) {
                const below = doc.line(number);
                if (!below.text.trim()) continue;
                if (indent(below.text) <= indent(line.text)) break;
                symbol.end = below.to;
            }
            return;
        }
        while (next < braces.length && braces[next][0] < symbol.from) next++;
        // The body is the first `{` outside parentheses, before the statement ends and before the next definition.
        for (let i = next; i < braces.length && braces[i][0] < (list[index + 1]?.from ?? Infinity); i++) {
            const between = state.sliceDoc(symbol.from, braces[i][0]);
            if (/;/.test(between)) break;
            if (between.split('(').length !== between.split(')').length) continue;
            symbol.end = braces[i][1];
            break;
        }
    });
    const open = [];
    for (const symbol of list) {
        while (open.length && open.at(-1).end < symbol.end) open.pop();
        symbol.parent = open.at(-1) ?? null;
        open.push(symbol);
    }
    cache.set(state.doc, { languageId, list });
    return list;
};

/** [{ kind, name, from, siblings: [{ kind, name, from }] }], outermost first. */
export const codePath = (state, pos, languageId) => {
    const list = outline(state, languageId);
    const inner = list.filter((symbol) => symbol.start <= pos && pos <= symbol.end).at(-1);
    const path = [];
    const brief = ({ kind, name, from }) => ({ kind, name, from });
    for (let symbol = inner; symbol; symbol = symbol.parent) path.unshift({ ...brief(symbol), siblings: list.filter((other) => other.parent === symbol.parent).map(brief) });
    const space = /^[ \t]*(?:namespace|package)[ \t]+([\w\\.]+)/m.exec(state.sliceDoc(0, Math.min(state.doc.length, 4000)));
    if (space && !path.some((crumb) => crumb.name === space[1])) path.unshift({ kind: 'namespace', name: space[1], from: space.index + space[0].length - space[1].length, siblings: [] });
    const word = identifierAt(state, pos);
    const node = word && syntaxTree(state).resolveInner(word.from, 1).name;
    if (node && /^Variable(Name|Definition)$/.test(node) && !path.some((crumb) => crumb.name === word.name) && !/^\s*\(/.test(state.sliceDoc(word.to, word.to + 3))) {
        const target = renameTarget(state, pos, languageId);
        path.push({ kind: 'variable', name: word.name, from: (target.local ? target.ranges[0] : findUsages(state, word.name)[0])?.from ?? word.from, siblings: [] });
    }
    return path;
};
