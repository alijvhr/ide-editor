/* Contract: rainbow brackets: (), [] and {} get `cm-rainbow-0…5` by nesting depth, ignoring those in strings and comments; only visible ones are decorated. */
import { syntaxTree } from '@codemirror/language';
import { Decoration, ViewPlugin } from '@codemirror/view';

const pairs = { ')': '(', ']': '[', '}': '{' };
const literal = /comment|string|regexp|^char|attributevalue/i;

/** Calls `visit(pos, char)` for each bracket in [from, to] that is code; stops when it returns true. */
export const eachBracket = (state, from, to, visit) => {
    const tree = syntaxTree(state);
    for (let chunks = state.doc.iterRange(from, to), pos = from; !chunks.next().done; pos += chunks.value.length) {
        for (const match of chunks.value.matchAll(/[()[\]{}]/g)) {
            const at = pos + match.index;
            // The innermost node, so code inside a template string's ${…} still counts.
            if (!literal.test(tree.resolveInner(at, 1).name) && visit(at, match[0])) return;
        }
    }
};

/** [{ pos, depth }] of the matched-or-open brackets inside `ranges` (sorted, [{ from, to }]). */
// shortcut: rescans from the top of the file on every change; cache per line if files of several MB lag.
export const bracketDepths = (state, ranges) => {
    const found = [];
    const stack = [];
    let index = 0;
    eachBracket(state, 0, ranges.at(-1)?.to ?? 0, (pos, char) => {
        let depth = stack.length;
        if (pairs[char]) {
            if (stack.at(-1) !== pairs[char]) return false;
            stack.pop();
            depth--;
        } else stack.push(char);
        while (index < ranges.length && ranges[index].to <= pos) index++;
        if (index < ranges.length && pos >= ranges[index].from) found.push({ pos, depth });
        return false;
    });
    return found;
};

const marks = Array.from({ length: 6 }, (_, i) => Decoration.mark({ class: `cm-rainbow-${i}` }));
const decorate = (view) => Decoration.set(bracketDepths(view.state, view.visibleRanges).map(({ pos, depth }) => marks[depth % marks.length].range(pos, pos + 1)));

export const rainbowBrackets = ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = decorate(view); }
    update(update) {
        if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) this.decorations = decorate(update.view);
    }
}, { decorations: (plugin) => plugin.decorations });
