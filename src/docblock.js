/* Contract: PhpStorm-like highlighting inside `/** …` doc comments: tags, types and variable names, for lezer and stream languages. */
import { syntaxTree } from '@codemirror/language';
import { Decoration, ViewPlugin } from '@codemirror/view';

const typed = /^@(?:(?:phpstan|psalm)-[\w-]+|param|returns?|var|throws|template(?:-\w+)?|extends|implements|mixin|use|property(?:-\w+)?|method|type|typedef|see|link|uses)$/;

/** End of the type expression starting at `from` (spaces inside brackets and around `|`, `&`, `:` belong to it). */
const typeEnd = (text, from) => {
    let depth = 0;
    let at = from;
    for (; at < text.length; at++) {
        const char = text[at];
        if ('<({['.includes(char)) depth++;
        else if ('>)}]'.includes(char) && text[at - 1] !== '-' && text[at - 1] !== '=') { if (!depth--) break; }
        else if (/\s/.test(char)) {
            if (char === '\n' && !depth) break;
            if (!depth && !/[|&:,]\s*$/.test(text.slice(from, at)) && !/^[ \t]*[|&:]/.test(text.slice(at))) break;
        }
        if (char === '*' && text[at + 1] === '/') break;
    }
    return at;
};

/** [{ from, to, kind: 'tag' | 'type' | 'variable' }] for one doc comment; [] for any other comment. */
export const docTokens = (text) => {
    if (!text.startsWith('/**')) return [];
    const tokens = [];
    const add = (from, to, kind) => { if (to > from) tokens.push({ from, to, kind }); };
    const skip = (at) => at + /^[ \t]*/.exec(text.slice(at))[0].length;
    const type = (at) => {
        const from = skip(at);
        if (from >= text.length || text[from] === '$' || text[from] === '*' || text[from] === '\n') return from;
        const end = typeEnd(text, from);
        // JSDoc braces are punctuation around the type.
        if (text[from] === '{' && text[end - 1] === '}') add(from + 1, end - 1, 'type');
        else add(from, end, 'type');
        return end;
    };
    for (const match of text.matchAll(/(?<![\w@])@[A-Za-z][\w-]*/g)) {
        const [tag] = match;
        const end = match.index + tag.length;
        add(match.index, end, 'tag');
        const inline = text[match.index - 1] === '{';
        if (inline ? tag !== '@link' && tag !== '@see' : !typed.test(tag)) continue;
        let next = skip(end);
        if (/^@(?:phpstan|psalm)-(?:ignore|suppress|pure|impure)/.test(tag)) continue;
        next = type(end);
        if (tag === '@method' && text.slice(match.index, next).endsWith('static')) next = type(next);
        const of = /^[ \t]+(?:of|as)[ \t]+/.exec(text.slice(next));
        if (of && tag.includes('template')) type(next + of[0].length);
        if (/-type$/.test(tag)) type(next);
    }
    for (const match of text.matchAll(/\$[A-Za-z_]\w*/g)) add(match.index, match.index + match[0].length, 'variable');
    return tokens.filter((token, index) => !tokens.some((other, i) => i < index && other.from < token.to && token.from < other.to))
        .sort((a, b) => a.from - b.from);
};

/** Comment ranges in [from, to]; the per-line pieces of a stream language are merged into one comment. */
export const comments = (state, from, to) => {
    const runs = [];
    syntaxTree(state).iterate({
        from, to,
        enter: (node) => {
            if (!/comment/i.test(node.name)) return true;
            const last = runs.at(-1);
            if (last && !state.sliceDoc(last.to, node.from).trim() && !state.sliceDoc(last.from, last.to).endsWith('*/')) last.to = node.to;
            else runs.push({ from: node.from, to: node.to });
            return false;
        },
    });
    return runs;
};

const marks = Object.fromEntries(['tag', 'type', 'variable'].map((kind) => [kind, Decoration.mark({ class: `cm-doc-${kind}` })]));

const decorate = (view) => {
    const ranges = [];
    const { doc } = view.state;
    let done = 0;
    for (const visible of view.visibleRanges) {
        // Start at the comment's opening when the viewport begins inside one.
        let line = doc.lineAt(visible.from);
        while (line.number > 1 && /^\s*\*/.test(line.text)) line = doc.line(line.number - 1);
        for (const run of comments(view.state, Math.max(done, line.from), visible.to)) {
            if (run.from < done) continue;
            done = run.to;
            for (const token of docTokens(view.state.sliceDoc(run.from, run.to))) ranges.push(marks[token.kind].range(run.from + token.from, run.from + token.to));
        }
    }
    return Decoration.set(ranges);
};

export const docBlocks = ViewPlugin.fromClass(class {
    constructor(view) { this.decorations = decorate(view); }
    update(update) {
        if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state)) this.decorations = decorate(update.view);
    }
}, { decorations: (plugin) => plugin.decorations });
