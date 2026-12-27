/* Contract: JetBrains Ctrl+W: grow each selection word → string contents → string → argument → brackets → line → block → file. */
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorSelection } from '@codemirror/state';
import { balanced } from './symbols.js';

const pairs = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };

/** Every bracket pair, ignoring brackets inside strings and comments. */
export const bracketPairs = (state, tree) => {
    const text = state.sliceDoc(0, state.doc.length);
    const skipped = [];
    tree.iterate({ enter: (node) => { if (/string|comment|regexp/i.test(node.name) && !/template|interpolation/i.test(node.name)) { skipped.push([node.from, node.to]); return false; } return true; } });
    const out = [];
    const stack = [];
    let next = 0;
    for (const { index, 0: char } of text.matchAll(/[()[\]{}]/g)) {
        while (next < skipped.length && skipped[next][1] <= index) next++;
        if (next < skipped.length && skipped[next][0] <= index) continue;
        if ('([{'.includes(char)) stack.push({ char, index });
        else if (stack.length && pairs[stack.at(-1).char] === char) out.push([stack.pop().index, index + 1]);
    }
    return out;
};

/** The next larger unit around `range`, or null at the whole document. */
export const expandRange = (state, range, languageId = '') => {
    const { doc } = state;
    const { from, to } = range;
    if (range.empty) {
        const word = state.wordAt(from);
        if (word) return word;
    }
    const candidates = [[0, doc.length]];
    const add = (start, end) => candidates.push([start, end]);
    const slice = (start, end) => state.sliceDoc(start, end);
    // Brackets or quotes: the contents (without surrounding blank space), then the whole.
    const wrapped = (start, end) => {
        add(start, end);
        if (end - start < 2 || pairs[slice(start, start + 1)] !== slice(end - 1, end)) return;
        const inner = slice(start + 1, end - 1);
        add(start + 1 + inner.length - inner.trimStart().length, end - 1 - (inner.length - inner.trimEnd().length));
        add(start + 1, end - 1);
    };
    const tree = ensureSyntaxTree(state, doc.length, 200) ?? syntaxTree(state);
    for (const side of [-1, 1]) {
        for (let node = tree.resolveInner(side < 0 ? to : from, side); node; node = node.parent) wrapped(node.from, node.to);
    }
    bracketPairs(state, tree).forEach(([start, end]) => wrapped(start, end));

    const first = doc.lineAt(from);
    const last = doc.lineAt(to);
    const text = slice(first.from, last.to);
    if (balanced(text)) {
        add(first.from + text.length - text.trimStart().length, last.from + last.text.trimEnd().length);
        add(first.from, last.to);
    }
    // Indentation blocks, where no bracket marks them.
    if (/^(python|yaml|ruby)$/.test(languageId)) {
        const indent = (line) => line.text.length - line.text.trimStart().length;
        let level = indent(first) + (first.text.trim() ? 0 : Infinity);
        for (let number = first.number; number >= 1; number--) {
            const head = doc.line(number);
            if (!head.text.trim() || (number < first.number && indent(head) >= level)) continue;
            level = indent(head);
            let end = head;
            for (let below = number + 1; below <= doc.lines; below++) {
                const line = doc.line(below);
                if (!line.text.trim()) continue;
                if (indent(line) <= level) break;
                end = line;
            }
            if (end.number > head.number && end.number >= last.number) {
                if (number < first.number) add(doc.line(number + 1).from, end.to);
                add(head.from + level, end.to);
                add(head.from, end.to);
            }
        }
    }
    const size = to - from;
    const best = candidates.filter(([start, end]) => start <= from && end >= to && end - start > size)
        .sort((a, b) => (a[1] - a[0]) - (b[1] - b[0]))[0];
    return best ? EditorSelection.range(best[0], best[1]) : null;
};
